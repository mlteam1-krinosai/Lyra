import React from 'react';
import { DashboardLayout, PageHeader } from '@/components/layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, CreditCard, TrendingUp, DollarSign, ArrowUpRight } from 'lucide-react';
import { mockAdminKPIs, mockRevenueData } from '@/lib/mock-data';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

const OverviewPage: React.FC = () => {
  const kpiCards = [
    {
      title: 'Total Clients',
      value: mockAdminKPIs.totalClients,
      icon: Users,
      change: '+3 this month',
    },
    {
      title: 'Active Subscriptions',
      value: mockAdminKPIs.activeSubscriptions,
      icon: CreditCard,
      change: '+2 from last month',
    },
    {
      title: 'Monthly Revenue',
      value: `$${mockAdminKPIs.mrr.toLocaleString()}`,
      icon: DollarSign,
      change: `+${mockAdminKPIs.growthRate}%`,
    },
    {
      title: 'Growth Rate',
      value: `${mockAdminKPIs.growthRate}%`,
      icon: TrendingUp,
      change: 'Month over month',
    },
  ];

  return (
    <DashboardLayout role="admin">
      <PageHeader
        title="Overview"
        description="Welcome back! Here's what's happening with True North."
      />

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        {kpiCards.map((kpi) => (
          <Card key={kpi.title} className="border-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{kpi.title}</p>
                  <p className="mt-1 text-2xl font-semibold text-charcoal">{kpi.value}</p>
                  <p className="mt-1 flex items-center text-xs text-primary">
                    <ArrowUpRight className="mr-1 h-3 w-3" />
                    {kpi.change}
                  </p>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
                  <kpi.icon className="h-6 w-6 text-primary" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Revenue Chart */}
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="text-charcoal">Revenue Overview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={mockRevenueData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(179, 66%, 47%)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(179, 66%, 47%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(210, 21%, 31%)" opacity={0.2} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: 'hsl(210, 14%, 40%)', fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fill: 'hsl(210, 14%, 40%)', fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => `$${value / 1000}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(0, 0%, 100%)',
                    border: '1px solid hsl(210, 21%, 31%)',
                    borderRadius: '8px',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                  }}
                  labelStyle={{ color: 'hsl(0, 0%, 12%)' }}
                  formatter={(value: number) => [`$${value.toLocaleString()}`, 'Revenue']}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="hsl(179, 66%, 47%)"
                  strokeWidth={2}
                  fill="url(#colorRevenue)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </DashboardLayout>
  );
};

export default OverviewPage;
