import React from "react";
import { DashboardLayout, PageHeader } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CreditCard,
  CheckCircle,
  Clock,
  XCircle,
  AlertCircle,
} from "lucide-react";
import { mockPayments, type Payment } from "@/lib/mock-data";

const PaymentsPage: React.FC = () => {
  const getStatusBadge = (status: Payment["status"]) => {
    const config = {
      paid: {
        icon: CheckCircle,
        className: "bg-green-100 text-green-800 border-green-200",
        label: "Paid",
      },
      pending: {
        icon: Clock,
        className: "bg-amber-100 text-amber-800 border-amber-200",
        label: "Pending",
      },
      failed: {
        icon: XCircle,
        className: "bg-red-100 text-red-800 border-red-200",
        label: "Failed",
      },
    };

    const { icon: Icon, className, label } = config[status];

    return (
      <Badge variant="outline" className={className}>
        <Icon className="mr-1 h-3 w-3" />
        {label}
      </Badge>
    );
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  // Calculate totals
  const totalPaid = mockPayments
    .filter((p) => p.status === "paid")
    .reduce((sum, p) => sum + p.amount, 0);
  const pendingAmount = mockPayments
    .filter((p) => p.status === "pending")
    .reduce((sum, p) => sum + p.amount, 0);

  return (
    <DashboardLayout role="admin">
      <PageHeader
        title="Payments"
        description="Track payment transactions and invoices"
      />

      {/* Coming Soon Alert */}
      <Alert className="mb-6 border-soft-aqua/30 bg-soft-aqua/10">
        <AlertCircle className="h-4 w-4 text-primary" />
        <AlertDescription className="text-charcoal">
          Billing integration coming soon. Payment data shown is for
          demonstration purposes.
        </AlertDescription>
      </Alert>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 mb-6">
        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Collected</p>
                <p className="mt-1 text-2xl font-semibold text-charcoal">
                  ${totalPaid.toLocaleString()}
                </p>
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
                <CheckCircle className="h-6 w-6 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Pending</p>
                <p className="mt-1 text-2xl font-semibold text-charcoal">
                  ${pendingAmount.toLocaleString()}
                </p>
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
                <Clock className="h-6 w-6 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Transactions</p>
                <p className="mt-1 text-2xl font-semibold text-charcoal">
                  {mockPayments.length}
                </p>
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
                <CreditCard className="h-6 w-6 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Payments Table */}
      <Card className="border-border">
        <CardHeader>
          <CardTitle className="text-charcoal">Recent Transactions</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-muted-foreground">Date</TableHead>
                  <TableHead className="text-muted-foreground">
                    Client
                  </TableHead>
                  <TableHead className="text-muted-foreground">
                    Invoice ID
                  </TableHead>
                  <TableHead className="text-muted-foreground">
                    Amount
                  </TableHead>
                  <TableHead className="text-muted-foreground">
                    Status
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mockPayments.map((payment) => (
                  <TableRow
                    key={payment.id}
                    className="border-border hover:bg-light-slate/30"
                  >
                    <TableCell className="text-charcoal">
                      {formatDate(payment.date)}
                    </TableCell>
                    <TableCell className="font-medium text-charcoal">
                      {payment.clientName}
                    </TableCell>
                    <TableCell className="font-mono text-sm text-muted-foreground">
                      {payment.invoiceId}
                    </TableCell>
                    <TableCell className="font-medium text-charcoal">
                      ${payment.amount}
                    </TableCell>
                    <TableCell>{getStatusBadge(payment.status)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </DashboardLayout>
  );
};

export default PaymentsPage;
