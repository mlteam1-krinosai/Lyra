"""
Clear vectors in Supabase `clinic_knowledge` before re-ingesting.

Requires .env with SUPABASE_URL and SUPABASE_SERVICE_KEY (service role).

Examples (from project root):

  # Wipe everything (global + all clinics' plan + case_doc)
  python clear_knowledge.py --all --yes

  # Only global rows
  python clear_knowledge.py --global-only --yes

  # One clinic: all plan + all case_doc for that clinic (global untouched)
  python clear_knowledge.py --clinic 550e8400-e29b-41d4-a716-446655440000 --yes

  # Only plan PDFs for a clinic
  python clear_knowledge.py --plan 550e8400-e29b-41d4-a716-446655440000 --yes

  # Only case-doc for one chat
  python clear_knowledge.py --case-doc 550e8400-e29b-41d4-a716-446655440000 660e8400-e29b-41d4-a716-446655440001 --yes

Or from Python:

  from rag_system import delete_all_clinic_knowledge
  delete_all_clinic_knowledge()
"""

from __future__ import annotations

import argparse
import sys
from uuid import UUID

from dotenv import load_dotenv

load_dotenv()


def main() -> int:
    parser = argparse.ArgumentParser(description="Delete rows from clinic_knowledge (Supabase).")
    parser.add_argument(
        "--yes",
        action="store_true",
        help="Required confirmation flag (prevents accidental runs).",
    )
    parser.add_argument(
        "--all",
        action="store_true",
        help="Delete every row in clinic_knowledge.",
    )
    parser.add_argument(
        "--global-only",
        action="store_true",
        help="Delete only source_type=global rows.",
    )
    parser.add_argument(
        "--clinic",
        metavar="UUID",
        help="Delete all plan + case_doc for this clinic (not global).",
    )
    parser.add_argument(
        "--plan",
        metavar="UUID",
        help="Delete plan rows for this clinic_id only.",
    )
    parser.add_argument(
        "--case-doc",
        nargs=2,
        metavar=("CLINIC_UUID", "CHAT_UUID"),
        help="Delete case_doc rows for this clinic + chat.",
    )

    args = parser.parse_args()

    if not args.yes:
        print("Refusing to run without --yes (safety).", file=sys.stderr)
        return 2

    modes = sum(
        bool(x)
        for x in (
            args.all,
            args.global_only,
            args.clinic,
            args.plan,
            args.case_doc,
        )
    )
    if modes != 1:
        print(
            "Choose exactly one of: --all | --global-only | --clinic UUID | --plan UUID | --case-doc CLINIC CHAT",
            file=sys.stderr,
        )
        return 2

    from rag_system.db import (
        delete_all_clinic_knowledge,
        delete_case_doc_knowledge,
        delete_clinic_scoped_knowledge,
        delete_global_knowledge,
        delete_plan_knowledge,
    )

    try:
        if args.all:
            delete_all_clinic_knowledge()
            print("Deleted all rows in clinic_knowledge.")
        elif args.global_only:
            delete_global_knowledge()
            print("Deleted global knowledge rows.")
        elif args.clinic:
            cid = UUID(args.clinic)
            delete_clinic_scoped_knowledge(cid)
            print(f"Deleted plan + case_doc for clinic {cid}.")
        elif args.plan:
            cid = UUID(args.plan)
            delete_plan_knowledge(cid)
            print(f"Deleted plan rows for clinic {cid}.")
        else:
            cid = UUID(args.case_doc[0])
            hid = UUID(args.case_doc[1])
            delete_case_doc_knowledge(cid, hid)
            print(f"Deleted case_doc for clinic {cid}, chat {hid}.")
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
