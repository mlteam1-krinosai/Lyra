import React, { useState, useEffect } from "react";
import { DashboardLayout, PageHeader } from "@/components/layout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Users, FileText, BarChart3 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";

interface ClinicClient {
  id: string;
  name: string;
  created_at: string;
}

const ClientsPage: React.FC = () => {
  const [clients, setClients] = useState<ClinicClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClient, setSelectedClient] = useState<ClinicClient | null>(null);

  useEffect(() => {
    supabase
      .from("clinics")
      .select("id, name, created_at")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!error && data) setClients(data);
        setLoading(false);
      });
  }, []);

  const getStatusBadge = () => (
    <Badge variant="outline" className="border-green-200 bg-green-100 text-green-800">
      Active
    </Badge>
  );

  const getTierBadge = () => (
    <Badge className="bg-secondary text-secondary-foreground">Starter</Badge>
  );

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

  return (
    <DashboardLayout role="admin">
      <PageHeader
        title="Clients"
        description="Manage client accounts and subscriptions"
      >
        <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
          <Users className="mr-2 h-4 w-4" />
          Add Client
        </Button>
      </PageHeader>

      <Card className="border-border">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-muted-foreground">Client Name</TableHead>
                  <TableHead className="text-muted-foreground">Status</TableHead>
                  <TableHead className="text-muted-foreground">Plan Tier</TableHead>
                  <TableHead className="text-muted-foreground">Monthly Value</TableHead>
                  <TableHead className="text-muted-foreground">Start Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <TableRow key={i} className="border-border">
                      <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-16" /></TableCell>
                      <TableCell><Skeleton className="h-5 w-20" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-16" /></TableCell>
                      <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    </TableRow>
                  ))
                ) : clients.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                      No clients found.
                    </TableCell>
                  </TableRow>
                ) : (
                  clients.map((client) => (
                    <TableRow
                      key={client.id}
                      className="border-border cursor-pointer hover:bg-light-slate/30"
                      onClick={() => setSelectedClient(client)}
                    >
                      <TableCell className="font-medium text-charcoal">
                        {client.name}
                      </TableCell>
                      <TableCell>{getStatusBadge()}</TableCell>
                      <TableCell>{getTierBadge()}</TableCell>
                      <TableCell className="text-muted-foreground">—</TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(client.created_at)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Client Detail Dialog */}
      <Dialog open={!!selectedClient} onOpenChange={() => setSelectedClient(null)}>
        <DialogContent className="max-w-lg border-border bg-card">
          {selectedClient && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center justify-between text-charcoal">
                  <span>{selectedClient.name}</span>
                  {getStatusBadge()}
                </DialogTitle>
              </DialogHeader>

              <div className="mt-4 space-y-6">
                {/* Subscription Info */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-sm text-muted-foreground">Subscription Tier</span>
                    <div className="mt-1">{getTierBadge()}</div>
                  </div>
                  <div>
                    <span className="text-sm text-muted-foreground">Monthly Value</span>
                    <p className="font-medium text-muted-foreground">—</p>
                  </div>
                  <div>
                    <span className="text-sm text-muted-foreground">Start Date</span>
                    <p className="font-medium text-charcoal">
                      {formatDate(selectedClient.created_at)}
                    </p>
                  </div>
                </div>

                {/* Usage Summary */}
                <div>
                  <h4 className="mb-3 text-sm font-semibold text-charcoal">Usage Summary</h4>
                  <div className="grid grid-cols-3 gap-3">
                    <Card className="border-border bg-card">
                      <CardContent className="p-4 text-center">
                        <FileText className="mx-auto h-5 w-5 text-primary" />
                        <p className="mt-2 text-lg font-semibold text-muted-foreground">—</p>
                        <p className="text-xs text-muted-foreground">Reports</p>
                      </CardContent>
                    </Card>
                    <Card className="border-border bg-card">
                      <CardContent className="p-4 text-center">
                        <BarChart3 className="mx-auto h-5 w-5 text-primary" />
                        <p className="mt-2 text-lg font-semibold text-muted-foreground">—</p>
                        <p className="text-xs text-muted-foreground">Plans</p>
                      </CardContent>
                    </Card>
                    <Card className="border-border bg-card">
                      <CardContent className="p-4 text-center">
                        <FileText className="mx-auto h-5 w-5 text-primary" />
                        <p className="mt-2 text-lg font-semibold text-muted-foreground">—</p>
                        <p className="text-xs text-muted-foreground">Documents</p>
                      </CardContent>
                    </Card>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex justify-end gap-3 border-t border-border pt-4">
                  <Button variant="outline">Edit Client</Button>
                  <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                    View Details
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

export default ClientsPage;
