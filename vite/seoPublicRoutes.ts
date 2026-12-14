// Build-time SEO metadata for the public, indexable routes.
//
// Source of truth for the initial (pre-JavaScript) HTML that crawlers and
// social scrapers read. Each title/description is copied verbatim from the
// page's existing <SEOHead> props; keep them in sync when a page changes.
// The route list must equal public/sitemap.xml and EXPECTED_PUBLIC_ROUTES in
// scripts/audit-sitemap.ts — `bun run seo:audit` fails on any drift.

export interface SeoPublicRoute {
  path: string;
  title: string;
  description: string;
}

export const SEO_BASE_URL = 'https://haultrackerpro.com';

export const SEO_PUBLIC_ROUTES: readonly SeoPublicRoute[] = [
  {
    path: "/",
    title: "HaulTrackerPro | Trucking Work, Recruiting & Business Tools",
    description: "Find trucking opportunities, track loads and expenses, manage recruiter workflows, and support driver clients through approved assistant and agency access.",
  },
  {
    path: "/features",
    title: "Features — Truck Driver Profit, Expense, RPM & Back-Office Agency Tools | HaulTrackerPro",
    description: "Track loads, fuel, expenses, real RPM, profit, contracts, parking, referrals, and settlement statements — plus driver assistants and a back-office agency workflow for managing approved driver clients with permission-based access.",
  },
  {
    path: "/pricing",
    title: "Pricing — Trucker Profit Tracker, Recruiter Tools & Back-Office Agency Software | HaulTrackerPro",
    description: "HaulTrackerPro pricing built around how you work — driver profit tracking (Free and Pro at $19.99/mo), recruiter opportunity and contract tools with free standard posting, and back-office assistant plus agency workspace plans.",
  },
  {
    path: "/recruiters",
    title: "For Recruiters — Truck Driver Recruiter Platform | HaulTrackerPro",
    description: "Trucking recruiter platform: complete, active recruiter workspaces can post 1 active standard driver opportunity free with unlimited drafts, without badge approval. Verified Recruiter badge review is separate. Paid plans add premium visibility, recruiter reports, and contract-management with AI risk review.",
  },
  {
    path: "/faq",
    title: "FAQ — Truck Driver Profit Tracking & Recruiter Platform | HaulTrackerPro",
    description: "Answers about tracking load profit, fuel and expenses, RPM, reports, recruiter opportunities, and driver referral tracking on HaulTrackerPro.",
  },
  {
    path: "/starter-kit",
    title: "Free Trucker Starter Kit — CDL Study, Checklists & Guides | HaulTrackerPro",
    description: "Download the Free Trucker Starter Kit — CDL study companion, test day checklist, owner-operator paperwork list, and the first 30 days success guide. Built for new and aspiring truck drivers.",
  },
  {
    path: "/terms",
    title: "Terms of Service | HaulTrackerPro",
    description: "Terms and conditions for using HaulTrackerPro.",
  },
  {
    path: "/privacy",
    title: "Privacy Policy | HaulTrackerPro",
    description: "Privacy policy explaining how HaulTrackerPro protects user data.",
  },
  {
    path: "/truck-driver-tax-deductions",
    title: "Truck Driver Tax Deductions | Maximize Your Write-Offs",
    description: "Learn the most common truck driver tax deductions including parking, tolls, truck supplies, food, and communication expenses.",
  },
  {
    path: "/owner-operator-expense-tracker",
    title: "Owner Operator Expense Tracker | Track Trucking Expenses Easily",
    description: "Track trucking expenses like parking, tolls, maintenance, and supplies with an expense tracker designed for owner operators.",
  },
  {
    path: "/trucking-profit-calculator",
    title: "Trucking Profit Calculator | Estimate Owner Operator Profit",
    description: "Calculate trucking profit after expenses, fuel, parking, and taxes. Use the trucking profit calculator built for owner operators.",
  },
  {
    path: "/trucker-bookkeeping-guide",
    title: "Trucker Bookkeeping Guide | Simple Accounting for Drivers",
    description: "Learn the basics of trucking bookkeeping including tracking loads, expenses, and profit for owner operators.",
  },
  {
    path: "/truck-driver-expenses",
    title: "Truck Driver Expenses | Complete List for Owner Operators",
    description: "Learn all common truck driver expenses including fuel, tolls, parking, supplies, maintenance, and communication costs.",
  },
  {
    path: "/truck-driver-per-diem",
    title: "Truck Driver Per Diem | How the Per Diem Deduction Works",
    description: "Learn how truck driver per diem works, how much you can deduct, and how to calculate your per diem deduction as a driver or owner operator.",
  },
  {
    path: "/owner-operator-salary",
    title: "Owner Operator Salary | How Much Do Owner Operators Make?",
    description: "Learn how much owner operator truck drivers make and how expenses affect trucking profit.",
  },
  {
    path: "/trucking-cost-per-mile",
    title: "Trucking Cost Per Mile | Calculate Operating Cost",
    description: "Learn how to calculate trucking cost per mile including fuel, maintenance, insurance, and other operating expenses.",
  },
  {
    path: "/trucking-expenses-list",
    title: "Trucking Expenses List | Complete Owner Operator Expense Guide",
    description: "A complete list of trucking expenses owner operators should track including fuel, tolls, maintenance, parking, supplies, and communication costs.",
  },
  {
    path: "/owner-operator-expenses-list",
    title: "Owner Operator Expenses List | Complete Guide for Truck Drivers",
    description: "Learn the most common owner operator trucking expenses including fuel, maintenance, parking, tolls, truck supplies, and operating costs.",
  },
  {
    path: "/trucking-finance-guides",
    title: "Trucking Finance Guides for Owner Operators",
    description: "Learn trucking expenses, cost per mile, tax deductions, and owner operator finances. Practical guides to help truck drivers understand real profit.",
  },
  {
    path: "/fuel-cost-per-mile-trucking",
    title: "Fuel Cost Per Mile Trucking | Calculate Your Diesel Costs",
    description: "Learn how to calculate fuel cost per mile for trucking. Understand diesel expenses, MPG impact, and how to lower your fuel cost per mile.",
  },
  {
    path: "/trucking-maintenance-cost-per-mile",
    title: "Trucking Maintenance Cost Per Mile | Repair Costs Guide",
    description: "Learn how to calculate trucking maintenance cost per mile including tires, brakes, engine work, and preventive upkeep.",
  },
  {
    path: "/truck-driver-fuel-expenses",
    title: "Truck Driver Fuel Expenses | Track & Reduce Diesel Costs",
    description: "Understand truck driver fuel expenses, what impacts diesel costs, and how to track fuel spending to improve profitability.",
  },
  {
    path: "/trucking-expense-categories",
    title: "Trucking Expense Categories | Organize Your Business Costs",
    description: "Complete list of trucking expense categories for owner operators. Organize fuel, maintenance, insurance, and operating costs for tax preparation.",
  },
  {
    path: "/owner-operator-tax-write-offs",
    title: "Owner Operator Tax Write-Offs | Complete Deduction List",
    description: "Complete list of owner operator tax write-offs including fuel, maintenance, insurance, meals, and business expenses you can deduct.",
  },
  {
    path: "/trucker-fuel-cost-calculator",
    title: "Trucker Fuel Cost Calculator | Estimate Diesel Expenses",
    description: "Use our trucker fuel cost calculator guide to estimate diesel expenses per trip, per mile, and per month based on your truck's MPG and diesel prices.",
  },
  {
    path: "/trucking-mileage-expense-guide",
    title: "Trucking Mileage Expense Guide | Cost Per Mile Breakdown",
    description: "Complete trucking mileage expense guide covering fuel, maintenance, tires, insurance, and depreciation costs per mile for owner operators.",
  },
  {
    path: "/trucker-cost-per-mile-breakdown",
    title: "Trucker Cost Per Mile Breakdown | Complete Analysis",
    description: "Detailed trucker cost per mile breakdown covering fuel, truck payments, insurance, maintenance, tires, and every operating expense category.",
  },
  {
    path: "/owner-operator-operating-costs",
    title: "Owner Operator Operating Costs | Fixed & Variable Expenses",
    description: "Complete breakdown of owner operator operating costs including fixed expenses like insurance and truck payments, and variable costs like fuel and maintenance.",
  },
  {
    path: "/truck-driver-operating-expenses",
    title: "Truck Driver Operating Expenses | Full Cost Guide",
    description: "Complete guide to truck driver operating expenses including fuel, maintenance, insurance, truck payments, and all costs of running a trucking business.",
  },
  {
    path: "/trucking-cost-per-mile-calculator",
    title: "Trucking Cost Per Mile Calculator | Owner Operator Tool",
    description: "Calculate your real trucking cost per mile. Enter fuel, maintenance, insurance, truck payment, and other expenses to see your true operating cost.",
  },
  {
    path: "/trucking-load-profit-calculator",
    title: "Trucking Load Profit Calculator | Is This Load Worth It?",
    description: "Calculate your real profit before accepting a trucking load. Enter load pay, miles, and expenses to see rate per mile, total cost, and estimated profit.",
  },
  {
    path: "/how-to-use-haultrackerpro",
    title: "How to Use HaulTrackerPro | Load, Expense, and Profit Tracking Guide",
    description: "Learn how to use HaulTrackerPro to log loads, track expenses, monitor fuel costs, calculate profit, and manage your trucking business like a pro.",
  },
  {
    path: "/tools/load-profit-calculator",
    title: "Load Profit Calculator for Truckers | HaulTrackerPro",
    description: "Calculate your true load profit after fuel, maintenance, taxes, and expenses. Free trucking load profit calculator.",
  },
  {
    path: "/tools/fuel-cost-per-mile",
    title: "Fuel Cost Per Mile Calculator for Truckers | HaulTrackerPro",
    description: "Calculate your fuel cost per mile and per load. Free trucking fuel cost calculator for owner operators.",
  },
  {
    path: "/trucking-contract-review",
    title: "AI Trucking Contract Review for Drivers",
    description: "Review trucking contracts with AI-assisted summaries, risk flags, and plain-English explanations before you approve or sign. Informational only, not legal advice.",
  },
  {
    path: "/owner-operator-contract-review",
    title: "Owner-Operator Contract Review Tool",
    description: "Understand owner-operator agreements with AI-assisted contract summaries, risk flags, and approval workflow protection before moving forward.",
  },
  {
    path: "/lease-purchase-contract-red-flags",
    title: "Lease-Purchase Contract Red Flags for Truckers",
    description: "Learn common lease-purchase trucking contract red flags, including escrow terms, deductions, maintenance responsibility, and walk-away risk.",
  },
  {
    path: "/trucking-escrow-agreement-review",
    title: "Trucking Escrow Agreement Review",
    description: "Review trucking escrow terms, deductions, refund conditions, and holdback language with AI-assisted summaries and plain-English explanations.",
  },
  {
    path: "/1099-truck-driver-contract-protection",
    title: "1099 Truck Driver Contract Protection",
    description: "HaulTrackerPro helps 1099 truck drivers review recruiter-sent contracts, spot risky terms, and protect the approval workflow before hired status.",
  },
  {
    path: "/ai-contract-review-for-truckers",
    title: "AI Contract Review for Truckers",
    description: "Use AI-assisted contract review to understand trucking agreements, identify risk flags, and make clearer decisions before approving or signing.",
  },
  {
    path: "/resources",
    title: "Trucking Resources for Profit, Expenses, Contracts & Recruiting | HaulTrackerPro",
    description: "Free trucking guides for owner-operators, 1099 drivers, and recruiters — load profit, real RPM, expenses, contracts, parking, and referral tracking.",
  },
  {
    path: "/resources/truck-driver-profit-tracking",
    title: "Truck Driver Profit Tracking Guide | HaulTrackerPro",
    description: "Learn why truck drivers should track real net profit, not just gross pay — fuel, DEF, tolls, parking, repairs, and RPM explained.",
  },
  {
    path: "/resources/load-profit-calculator",
    title: "Load Profit Calculator for Truck Drivers | HaulTrackerPro",
    description: "Estimate whether a load is worth taking. Learn how rate, loaded miles, deadhead, fuel, and expenses determine real RPM and net profit.",
  },
  {
    path: "/resources/real-rpm-trucking",
    title: "Real RPM in Trucking: Loaded Miles, Deadhead & Expenses | HaulTrackerPro",
    description: "Understand real rate per mile in trucking. Learn how loaded miles, deadhead, and operating costs change your true RPM.",
  },
  {
    path: "/resources/1099-truck-driver-expenses",
    title: "1099 Truck Driver Expense Tracking Guide | HaulTrackerPro",
    description: "Learn how 1099 truck drivers can organize expenses and receipts for cleaner records and easier tax preparation.",
  },
  {
    path: "/resources/trucking-contract-clarity",
    title: "Trucking Contract Clarity Guide for Drivers | HaulTrackerPro",
    description: "Learn how to review trucking contracts more carefully — payment terms, chargebacks, non-compete, and termination clauses.",
  },
  {
    path: "/resources/truck-parking-tracker",
    title: "Truck Parking Tracker Guide | HaulTrackerPro",
    description: "Learn how driver-reported truck parking availability and community updates can help you plan stops with better visibility.",
  },
  {
    path: "/resources/driver-referral-tracking",
    title: "Driver Referral Tracking for Trucking Opportunities | HaulTrackerPro",
    description: "Learn how drivers can refer other drivers to recruiter opportunities and track referral progress with recruiter-stated terms.",
  },
  {
    path: "/resources/trucking-recruiter-tools",
    title: "Trucking Recruiter Tools & Driver Referral Tracking | HaulTrackerPro",
    description: "Recruiter profile eligibility, unlimited standard opportunities, applicant tracking, referral analytics, premium visibility, and contract workflow tools.",
  },
  {
    path: "/about",
    title: "About Haul Tracker Pro — Trucking Profit Tracker Built for Owner-Operators",
    description: "Learn why Haul Tracker Pro was built for owner-operators, lease drivers, and 1099 truck drivers who need clearer load profit, fuel, expense, RPM, report, and contract tracking.",
  },
  {
    path: "/assistants-agencies",
    title: "Assistants & Agencies — Trucking Back-Office Side Hustle | HaulTrackerPro",
    description: "Use HaulTracker Pro to help truckers manage loads, expenses, fuel logs, and reports. Build a back-office side hustle or run a multi-driver trucking agency, with driver-approved access and full audit logs.",
  },
  {
    path: "/recruiter/features",
    title: "Recruiter Features — Trucking Recruiter Platform | HaulTrackerPro",
    description: "Trucking recruiter tools: structured opportunity posting (1 active free, up to 25 on paid plans), applicant tracking, driver referral tracking, contract workflow tools, and settlement statements on paid plans.",
  },
  {
    path: "/recruiter/faq",
    title: "Recruiter FAQ | HaulTrackerPro",
    description: "Answers for recruiters: unlocking standard posting after profile completion, separate Verified Recruiter badge review, billing, applicants, and contract workflow tools on HaulTrackerPro.",
  },
  {
    path: "/recruiter/guide",
    title: "Recruiter User Guide | HaulTrackerPro",
    description: "Step-by-step guide for trucking recruiters: add the recruiter workspace, complete your profile to unlock standard posting, request Verified Recruiter badge review separately, manage applicants, and use Growth/Fleet contract-management with AI-assisted risk review.",
  },
  {
    path: "/recruiter/updates",
    title: "What's New for Recruiters | HaulTrackerPro",
    description: "Recent updates and improvements for HaulTrackerPro recruiters.",
  },
  {
    path: "/haultrackerpro-vs-spreadsheets",
    title: "Haul Tracker Pro vs Spreadsheets — Truck Driver Profit Tracking Comparison",
    description: "Compare Haul Tracker Pro and spreadsheets for tracking trucking loads, fuel, expenses, deadhead miles, RPM, net profit, payment status, and reports.",
  },
  {
    path: "/haultrackerpro-vs-quickbooks",
    title: "Haul Tracker Pro vs QuickBooks — Trucking Profit Tracker vs General Bookkeeping",
    description: "Compare Haul Tracker Pro and QuickBooks for owner-operators, lease drivers, and 1099 truck drivers who need trucking-specific load, fuel, expense, RPM, and profit tracking.",
  },
  {
    path: "/best-truck-driver-profit-tracker",
    title: "Best Truck Driver Profit Tracker — What Owner-Operators Should Look For",
    description: "Learn what to look for in a truck driver profit tracker, including load tracking, fuel, expenses, deadhead miles, RPM, net profit, payment status, and reports.",
  },
];
