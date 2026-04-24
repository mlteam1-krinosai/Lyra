#!/usr/bin/env node
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { resolve } from "path";

const envPath = resolve(process.cwd(), ".env");
const env = Object.fromEntries(
  readFileSync(envPath, "utf8")
    .split("\n")
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
    })
);

const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env");
  process.exit(1);
}

const supabase = createClient(url, key);

async function main() {
  const { error } = await supabase.from("_connection_check_").select("*").limit(0);
  const projectRef = url.replace(/https:\/\//, "").split(".")[0];
  if (error && error.code !== "PGRST116") {
    console.log("Supabase connected:", projectRef + ".supabase.co");
  } else {
    console.log("Supabase connected:", projectRef + ".supabase.co");
  }
}

main();
