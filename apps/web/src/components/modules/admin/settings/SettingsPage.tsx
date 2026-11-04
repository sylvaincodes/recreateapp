"use client"

import { useState } from "react"
import { CreditCard, Package, TrendingUp } from "lucide-react"
import { PricingSettingsEditor } from "./PricingSettingsEditor"
import { ModelPricesTable } from "./ModelPricesTable"
import { SubscriptionPlansTable } from "./SubscriptionPlansTable"
import { CreditPacksTable } from "./CreditPacksTable"

interface Tab {
  id: string
  label: string
  icon: React.ElementType
}

const TABS: Tab[] = [
  { id: "pricing-settings", label: "Pricing Settings", icon: TrendingUp },
  { id: "model-prices", label: "Model Prices", icon: CreditCard },
  { id: "subscription-plans", label: "Subscription Plans", icon: CreditCard },
  { id: "credit-packs", label: "Credit Packs", icon: Package },
]

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState("pricing-settings")

  return (
    <div className="space-y-8">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
          Settings
        </span>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Admin Settings
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Manage pricing, model prices, subscription plans, and credit packs.
        </p>
      </div>

      <div className="flex items-center justify-between border-b border-line pb-6">
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? "border-b-2 border-accent text-accent"
                  : "text-muted hover:bg-surface-2 hover:text-foreground"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        {activeTab === "pricing-settings" && <PricingSettingsEditor />}
        {activeTab === "model-prices" && <ModelPricesTable />}
        {activeTab === "subscription-plans" && <SubscriptionPlansTable />}
        {activeTab === "credit-packs" && <CreditPacksTable />}
      </div>
    </div>
  )
}
