// Mock data for True North platform

export interface Payment {
  id: string;
  date: string;
  amount: number;
  status: "paid" | "pending" | "failed";
  invoiceId: string;
  clientName: string;
}

export interface PricingTier {
  id: string;
  name: string;
  monthlyPrice: number;
  features: string[];
  limits: {
    reports: number | "unlimited";
    plans: number | "unlimited";
    users: number | "unlimited";
  };
  popular?: boolean;
}

// Mock Payments
export const mockPayments: Payment[] = [
  {
    id: "1",
    date: "2024-01-15",
    amount: 599,
    status: "paid",
    invoiceId: "INV-2024-001",
    clientName: "Family Dental Care",
  },
  {
    id: "2",
    date: "2024-01-15",
    amount: 299,
    status: "paid",
    invoiceId: "INV-2024-002",
    clientName: "Bright Smile Dental",
  },
  {
    id: "3",
    date: "2024-01-14",
    amount: 99,
    status: "paid",
    invoiceId: "INV-2024-003",
    clientName: "Downtown Dentistry",
  },
  {
    id: "4",
    date: "2024-01-14",
    amount: 0,
    status: "pending",
    invoiceId: "INV-2024-004",
    clientName: "Smile Solutions",
  },
  {
    id: "5",
    date: "2024-01-13",
    amount: 299,
    status: "paid",
    invoiceId: "INV-2024-005",
    clientName: "Pediatric Dental Group",
  },
];

// Mock Pricing Tiers
export const mockPricingTiers: PricingTier[] = [
  {
    id: "starter",
    name: "Starter",
    monthlyPrice: 99,
    features: [
      "Up to 25 reports per month",
      "Basic plan analysis",
      "Email support",
      "Standard processing speed",
      "2 team members",
    ],
    limits: {
      reports: 25,
      plans: 10,
      users: 2,
    },
  },
  {
    id: "professional",
    name: "Professional",
    monthlyPrice: 299,
    features: [
      "Up to 100 reports per month",
      "Advanced plan analysis with Lyra AI",
      "Priority email & chat support",
      "Fast processing speed",
      "Up to 10 team members",
      "Custom plan templates",
      "API access",
    ],
    limits: {
      reports: 100,
      plans: 50,
      users: 10,
    },
    popular: true,
  },
  {
    id: "enterprise",
    name: "Enterprise",
    monthlyPrice: 599,
    features: [
      "Unlimited reports",
      "Full Lyra AI capabilities",
      "Dedicated account manager",
      "Instant processing",
      "Unlimited team members",
      "Custom integrations",
      "Advanced analytics",
      "SSO & enhanced security",
      "SLA guarantee",
    ],
    limits: {
      reports: "unlimited",
      plans: "unlimited",
      users: "unlimited",
    },
  },
];

// Revenue chart data
export const mockRevenueData = [
  { month: "Jul", revenue: 12400 },
  { month: "Aug", revenue: 14200 },
  { month: "Sep", revenue: 15800 },
  { month: "Oct", revenue: 17100 },
  { month: "Nov", revenue: 18900 },
  { month: "Dec", revenue: 20500 },
  { month: "Jan", revenue: 22300 },
];

// Admin KPIs
export const mockAdminKPIs = {
  totalClients: 5,
  activeSubscriptions: 12,
  mrr: 4188,
  revenueThisMonth: 4188,
  growthRate: 8.8,
};
