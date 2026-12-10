import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Search,
  Download,
  MoreHorizontal,
  Eye,
  CheckCircle,
  AlertCircle,
  Lock,
  Unlock,
  FileText,
  Upload,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  useAdminListEscrows,
  useAdminListDisputes,
  useAdminForceReleaseEscrow,
  useAdminFreezeEscrow,
  useAdminUnfreezeEscrow,
  useGetAuditLogs,
  useGetEscrowAttachments,
  type AdminDispute,
  type AdminEscrow,
  type EscrowAttachment,
} from "@/hooks/admin";
import { userLabel } from "@/lib/userLabel";
import { codeLabel } from "@/lib/codeLabel";


// Map API uppercase statuses to display labels
const STATUS_DISPLAY: Record<AdminEscrow["status"], string> = {
  PENDING: "Pending",
  HELD: "Held",
  RELEASED: "Released",
  FROZEN: "Frozen",
  REFUNDED: "Refunded",
  DISPUTED: "Disputed",
};

const formatCurrency = (amount: number, currency?: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency ?? "USD",
  }).format(amount);

const formatDate = (dateString: string) =>
  new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/** How a dispute is offered in the freeze dialog: reason, status, date (never its id). */
const disputeOptionLabel = (dispute: AdminDispute) =>
  `${codeLabel(dispute.reason, "Dispute")} · ${codeLabel(dispute.status)} · ${formatDate(dispute.createdAt)}`;

/** How the console names an escrow: there is no human reference, so amount + date. */
const escrowSummary = (escrow: AdminEscrow) =>
  `${formatCurrency(escrow.totalAmount, escrow.currency)} · ${formatDate(escrow.createdAt)}`;

export default function EscrowManagement() {
  const { toast } = useToast();
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const LIMIT = 20;

  const [selectedTransactions, setSelectedTransactions] = useState<string[]>([]);
  const [selectedEscrow, setSelectedEscrow] = useState<AdminEscrow | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [releaseModalOpen, setReleaseModalOpen] = useState(false);
  const [freezeModalOpen, setFreezeModalOpen] = useState(false);
  const [unfreezeModalOpen, setUnfreezeModalOpen] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState("");
  const [freezeReason, setFreezeReason] = useState("");
  const [freezeDisputeId, setFreezeDisputeId] = useState("");

  // Live data
  const { data, loading, refetch } = useAdminListEscrows({
    status: statusFilter === "all" ? undefined : statusFilter,
    page,
    limit: LIMIT,
  });

  const [forceRelease, { loading: releasing }] = useAdminForceReleaseEscrow();
  const [freezeEscrow, { loading: freezing }] = useAdminFreezeEscrow();
  const [unfreezeEscrow, { loading: unfreezing }] = useAdminUnfreezeEscrow();

  const { data: escrowAuditData } = useGetAuditLogs({
    resourceId: selectedEscrow?.id ?? null,
    resourceType: "escrow",
    limit: 20,
  });

  const { data: attachmentsData, loading: attachmentsLoading } =
    useGetEscrowAttachments(selectedEscrow?.id ?? null, 50);

  // The freeze dialog picks the escrow's dispute from a list instead of asking
  // for a typed id. Fetched only while the dialog is open; disputes carry the
  // escrow id (or its payment intent), which is how they are matched.
  const { data: disputesData, loading: disputesLoading } = useAdminListDisputes({
    limit: 100,
    skip: !freezeModalOpen,
  });
  const freezeCandidates = useMemo(() => {
    if (!selectedEscrow) return [];
    return (disputesData?.adminListDisputes?.disputes ?? []).filter(
      (d) =>
        d.escrowId === selectedEscrow.id ||
        (!!selectedEscrow.paymentIntentId && d.paymentIntentId === selectedEscrow.paymentIntentId),
    );
  }, [disputesData, selectedEscrow]);
  useEffect(() => {
    if (!freezeModalOpen || freezeCandidates.length === 0) return;
    if (!freezeCandidates.some((d) => d.id === freezeDisputeId)) {
      setFreezeDisputeId(freezeCandidates.length === 1 ? freezeCandidates[0].id : "");
    }
  }, [freezeModalOpen, freezeCandidates, freezeDisputeId]);

  const escrows: AdminEscrow[] = data?.adminListEscrows?.escrows ?? [];
  const total: number = data?.adminListEscrows?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / LIMIT));

  // Client-side search over what the table shows (amount, currency, status).
  // A pasted reference (e.g. from an alert email) still matches, but no id is
  // ever displayed.
  const filteredEscrows = escrows.filter((e) => {
    if (!searchQuery) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      formatCurrency(e.totalAmount, e.currency).toLowerCase().includes(q) ||
      String(e.totalAmount).includes(q) ||
      (e.currency ?? "").toLowerCase().includes(q) ||
      STATUS_DISPLAY[e.status]?.toLowerCase().includes(q) ||
      e.id.toLowerCase() === q ||
      (e.paymentIntentId ?? "").toLowerCase() === q
    );
  });

  const getStatusBadge = (status: AdminEscrow["status"]) => {
    const variants: Record<AdminEscrow["status"], string> = {
      PENDING: "bg-warning/20 text-warning border-warning/50",
      HELD: "bg-info/20 text-info border-info/50",
      RELEASED: "bg-success/20 text-success border-success/50",
      FROZEN: "bg-info/20 text-info border-info/50",
      REFUNDED: "bg-muted text-muted-foreground",
      DISPUTED: "bg-destructive/20 text-destructive border-destructive/50",
    };
    return (
      <Badge variant="outline" className={variants[status]}>
        {STATUS_DISPLAY[status]}
      </Badge>
    );
  };


  const handleSelectAll = (checked: boolean) => {
    setSelectedTransactions(checked ? filteredEscrows.map((e) => e.id) : []);
  };

  const handleSelectTransaction = (id: string, checked: boolean) => {
    setSelectedTransactions((prev) =>
      checked ? [...prev, id] : prev.filter((i) => i !== id)
    );
  };

  const openDetail = (escrow: AdminEscrow) => {
    setSelectedEscrow(escrow);
    setDetailOpen(true);
  };

  const openReleaseModal = (escrow: AdminEscrow) => {
    setSelectedEscrow(escrow);
    setReleaseModalOpen(true);
  };

  const openFreezeModal = (escrow: AdminEscrow) => {
    setSelectedEscrow(escrow);
    setFreezeDisputeId(escrow.disputeId ?? "");
    setFreezeModalOpen(true);
  };

  const openUnfreezeModal = (escrow: AdminEscrow) => {
    setSelectedEscrow(escrow);
    setUnfreezeModalOpen(true);
  };

  const handleForceRelease = async () => {
    if (!selectedEscrow) return;
    try {
      await forceRelease({
        variables: { escrowId: selectedEscrow.id, reason: releaseNotes },
      });
      toast({
        title: "Funds Force-Released",
        description: `Escrow of ${escrowSummary(selectedEscrow)} has been force-released.`,
      });
      setReleaseModalOpen(false);
      setReleaseNotes("");
      refetch();
    } catch (err: unknown) {
      toast({
        title: "Release Failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  const handleFreeze = async () => {
    if (!selectedEscrow) return;
    try {
      await freezeEscrow({
        variables: {
          escrowId: selectedEscrow.id,
          disputeId: freezeDisputeId,
          reason: freezeReason,
        },
      });
      toast({
        title: "Escrow Frozen",
        description: `Escrow of ${escrowSummary(selectedEscrow)} has been frozen.`,
      });
      setFreezeModalOpen(false);
      setFreezeReason("");
      setFreezeDisputeId("");
      refetch();
    } catch (err: unknown) {
      toast({
        title: "Freeze Failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  const handleUnfreeze = async () => {
    if (!selectedEscrow) return;
    try {
      await unfreezeEscrow({
        variables: {
          escrowId: selectedEscrow.id,
          disputeId: selectedEscrow.disputeId ?? "",
        },
      });
      toast({
        title: "Escrow Unfrozen",
        description: `Escrow of ${escrowSummary(selectedEscrow)} has been unfrozen.`,
      });
      setUnfreezeModalOpen(false);
      refetch();
    } catch (err: unknown) {
      toast({
        title: "Unfreeze Failed",
        description: err instanceof Error ? err.message : "An error occurred",
        variant: "destructive",
      });
    }
  };

  const handleExport = () => {
    toast({
      title: "Export Started",
      description: "Your escrow transactions export is being prepared",
    });
  };

  return (
    <AdminLayout>
      <div className="space-y-6 animate-fade-in">
        {/* Header */}
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-foreground">{t('escrow.title')}</h1>
          <p className="text-muted-foreground">{t('escrow.searchPlaceholder')}</p>
        </div>

        <SectionTabs section="payments" labelKey="nav.payments" />

        {/* Top Bar */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by amount, currency or status..."
                className="pl-10 bg-card border-border"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full sm:w-[160px] bg-card border-border">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="HELD">Held</SelectItem>
                <SelectItem value="RELEASED">Released</SelectItem>
                <SelectItem value="FROZEN">Frozen</SelectItem>
                <SelectItem value="REFUNDED">Refunded</SelectItem>
                <SelectItem value="DISPUTED">Disputed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button onClick={handleExport} className="bg-primary hover:bg-primary/90">
            <Download className="h-4 w-4 mr-2" />
            Export Transactions
          </Button>
        </div>

        {/* Table */}
        <div className="glass rounded-xl border border-border overflow-hidden">
          <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="w-12">
                  <Checkbox
                    checked={filteredEscrows.length > 0 && selectedTransactions.length === filteredEscrows.length}
                    onCheckedChange={handleSelectAll}
                  />
                </TableHead>
                <TableHead>Total Amount</TableHead>
                <TableHead>Released</TableHead>
                <TableHead>Remaining</TableHead>
                <TableHead>Currency</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created At</TableHead>
                <TableHead className="w-12">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                    Loading escrows...
                  </TableCell>
                </TableRow>
              )}
              {!loading && filteredEscrows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                    No escrow transactions found.
                  </TableCell>
                </TableRow>
              )}
              {!loading && filteredEscrows.map((escrow) => (
                <TableRow key={escrow.id} className="border-border">
                  <TableCell>
                    <Checkbox
                      checked={selectedTransactions.includes(escrow.id)}
                      onCheckedChange={(checked) =>
                        handleSelectTransaction(escrow.id, checked as boolean)
                      }
                    />
                  </TableCell>
                  <TableCell className="font-semibold text-foreground">
                    {formatCurrency(escrow.totalAmount, escrow.currency)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {escrow.releasedAmount != null
                      ? formatCurrency(escrow.releasedAmount, escrow.currency)
                      : "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {escrow.remainingAmount != null
                      ? formatCurrency(escrow.remainingAmount, escrow.currency)
                      : "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground uppercase text-xs">
                    {escrow.currency ?? "USD"}
                  </TableCell>
                  <TableCell>{getStatusBadge(escrow.status)}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {formatDate(escrow.createdAt)}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Escrow actions">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="bg-card border-border">
                        <DropdownMenuItem onClick={() => openDetail(escrow)}>
                          <Eye className="h-4 w-4 mr-2" /> View Details
                        </DropdownMenuItem>
                        {escrow.status !== "RELEASED" && escrow.status !== "REFUNDED" && (
                          <DropdownMenuItem onClick={() => openReleaseModal(escrow)}>
                            <CheckCircle className="h-4 w-4 mr-2" /> Force Release
                          </DropdownMenuItem>
                        )}
                        {escrow.status === "HELD" && (
                          <DropdownMenuItem onClick={() => openFreezeModal(escrow)}>
                            <Lock className="h-4 w-4 mr-2" /> Freeze Escrow
                          </DropdownMenuItem>
                        )}
                        {escrow.status === "FROZEN" && (
                          <DropdownMenuItem onClick={() => openUnfreezeModal(escrow)}>
                            <Unlock className="h-4 w-4 mr-2" /> Unfreeze Escrow
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col gap-2 px-4 py-3 border-t border-border sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Showing {filteredEscrows.length} of {total} escrows
            </p>
            <div className="flex flex-wrap lg:flex-nowrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                aria-label="Previous page"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <Button
                  key={p}
                  variant="outline"
                  size="sm"
                  className={p === page ? "bg-primary/10 border-primary/50" : ""}
                  onClick={() => setPage(p)}
                >
                  {p}
                </Button>
              ))}
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                aria-label="Next page"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Escrow Detail Sheet */}
        <Sheet open={detailOpen} onOpenChange={setDetailOpen}>
          <SheetContent className="w-full sm:max-w-2xl bg-card border-border overflow-y-auto">
            <SheetHeader>
              <SheetTitle className="text-foreground">
                {selectedEscrow ? `Escrow · ${escrowSummary(selectedEscrow)}` : "Escrow"}
              </SheetTitle>
              <div className="flex flex-wrap gap-2 pt-2">
                {selectedEscrow && getStatusBadge(selectedEscrow.status)}
              </div>
            </SheetHeader>

            <Tabs defaultValue="overview" className="mt-6">
              <TabsList className="h-auto flex-wrap lg:flex-nowrap justify-start bg-muted/50">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="history">Transaction History</TabsTrigger>
                <TabsTrigger value="attachments">Attachments</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-4 mt-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label className="text-muted-foreground text-xs">Total Amount</Label>
                    <p className="text-foreground font-semibold">
                      {selectedEscrow &&
                        formatCurrency(selectedEscrow.totalAmount, selectedEscrow.currency)}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground text-xs">Released Amount</Label>
                    <p className="text-foreground">
                      {selectedEscrow?.releasedAmount != null
                        ? formatCurrency(selectedEscrow.releasedAmount, selectedEscrow.currency)
                        : "—"}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground text-xs">Remaining Amount</Label>
                    <p className="text-foreground">
                      {selectedEscrow?.remainingAmount != null
                        ? formatCurrency(selectedEscrow.remainingAmount, selectedEscrow.currency)
                        : "—"}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground text-xs">Currency</Label>
                    <p className="text-foreground uppercase">
                      {selectedEscrow?.currency ?? "USD"}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground text-xs">Release Mode</Label>
                    <p className="text-foreground">{selectedEscrow?.releaseMode ?? "—"}</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground text-xs">Dispute</Label>
                    <p className="text-foreground">
                      {selectedEscrow?.disputeId ? "Linked to a dispute" : "None"}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground text-xs">Created At</Label>
                    <p className="text-muted-foreground text-sm">
                      {selectedEscrow && formatDate(selectedEscrow.createdAt)}
                    </p>
                  </div>
                  {selectedEscrow?.frozenAt && (
                    <div className="space-y-1">
                      <Label className="text-muted-foreground text-xs">Frozen At</Label>
                      <p className="text-muted-foreground text-sm">
                        {formatDate(selectedEscrow.frozenAt)}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex gap-2 pt-4">
                  {selectedEscrow?.status !== "RELEASED" &&
                    selectedEscrow?.status !== "REFUNDED" && (
                      <Button
                        onClick={() => {
                          setDetailOpen(false);
                          openReleaseModal(selectedEscrow!);
                        }}
                        className="bg-success hover:bg-success/90 text-success-foreground"
                      >
                        <CheckCircle className="h-4 w-4 mr-2" /> Force Release
                      </Button>
                    )}
                  {selectedEscrow?.status === "HELD" && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setDetailOpen(false);
                        openFreezeModal(selectedEscrow!);
                      }}
                      className="border-warning/50 text-warning hover:bg-warning/10"
                    >
                      <Lock className="h-4 w-4 mr-2" /> Freeze
                    </Button>
                  )}
                  {selectedEscrow?.status === "FROZEN" && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setDetailOpen(false);
                        openUnfreezeModal(selectedEscrow!);
                      }}
                      className="border-info/50 text-info hover:bg-info/10"
                    >
                      <Unlock className="h-4 w-4 mr-2" /> Unfreeze
                    </Button>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="history" className="mt-4">
                <div className="space-y-4">
                  <div className="flex justify-between gap-3 items-center">
                    <h4 className="text-sm font-medium text-foreground">Transaction History</h4>
                    <Button variant="outline" size="sm">
                      <Download className="h-4 w-4 mr-2" /> Export CSV
                    </Button>
                  </div>
                  <div className="border border-border rounded-lg overflow-hidden overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-border">
                          <TableHead>Timestamp</TableHead>
                          <TableHead>Action</TableHead>
                          <TableHead>Performed By</TableHead>
                          <TableHead>Notes</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(escrowAuditData?.getAuditLogs?.items ?? []).length === 0 ? (
                          <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">No audit events found for this escrow</TableCell></TableRow>
                        ) : (
                          (escrowAuditData?.getAuditLogs?.items ?? []).map((entry: { id: string; actorId?: string; actorEmail?: string; actorLabel?: string; action: string; createdAt: string; ipAddress?: string }) => (
                            <TableRow key={entry.id} className="border-border">
                              <TableCell className="text-muted-foreground text-sm">
                                {new Date(entry.createdAt).toLocaleString()}
                              </TableCell>
                              <TableCell className="text-foreground">{entry.action}</TableCell>
                              <TableCell className="text-muted-foreground">
                                {userLabel({ name: entry.actorLabel, email: entry.actorEmail }, entry.actorId ? t("common.unknownUser") : t("common.system"))}
                              </TableCell>
                              <TableCell className="text-muted-foreground text-sm">
                                {entry.ipAddress ?? "—"}
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="attachments" className="mt-4">
                <div className="space-y-4">
                  <div className="flex justify-between gap-3 items-center">
                    <h4 className="text-sm font-medium text-foreground">Attachments / Proof</h4>
                    <Button variant="outline" size="sm">
                      <Upload className="h-4 w-4 mr-2" /> Upload File
                    </Button>
                  </div>
                  {attachmentsLoading ? (
                    <div className="py-8 text-center text-sm text-muted-foreground">
                      Loading attachments…
                    </div>
                  ) : (attachmentsData?.getEscrowAttachments?.items ?? []).length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border p-6 text-center">
                      <FileText className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
                      <p className="text-sm text-muted-foreground">No attachments found for this escrow.</p>
                    </div>
                  ) : (
                    <div className="border border-border rounded-lg overflow-hidden overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="border-border">
                            <TableHead>File Name</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Size</TableHead>
                            <TableHead>Uploaded By</TableHead>
                            <TableHead>Date</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(attachmentsData?.getEscrowAttachments?.items ?? []).map(
                            (attachment: EscrowAttachment) => (
                              <TableRow key={attachment.id} className="border-border">
                                <TableCell className="font-medium text-foreground">
                                  <a
                                    href={attachment.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-2 hover:underline"
                                  >
                                    <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                                    {attachment.fileName}
                                  </a>
                                </TableCell>
                                <TableCell className="text-muted-foreground text-xs uppercase">
                                  {attachment.fileType}
                                </TableCell>
                                <TableCell className="text-muted-foreground text-sm">
                                  {attachment.fileSize >= 1024 * 1024
                                    ? `${(attachment.fileSize / (1024 * 1024)).toFixed(1)} MB`
                                    : attachment.fileSize >= 1024
                                    ? `${(attachment.fileSize / 1024).toFixed(1)} KB`
                                    : `${attachment.fileSize} B`}
                                </TableCell>
                                <TableCell className="text-muted-foreground text-sm">
                                  {userLabel({ name: attachment.uploadedByName }, t("common.unknownUser"))}
                                </TableCell>
                                <TableCell className="text-muted-foreground text-sm">
                                  {formatDate(attachment.createdAt)}
                                </TableCell>
                              </TableRow>
                            ),
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          </SheetContent>
        </Sheet>

        {/* Force Release Modal */}
        <Dialog open={releaseModalOpen} onOpenChange={setReleaseModalOpen}>
          <DialogContent className="bg-card border-border">
            <DialogHeader>
              <DialogTitle>Force Release Escrow</DialogTitle>
              <DialogDescription>
                Force-release the funds held in this escrow
                {selectedEscrow && <> ({escrowSummary(selectedEscrow)})</>}.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="releaseNotes">Reason for Release *</Label>
                <Textarea
                  id="releaseNotes"
                  value={releaseNotes}
                  onChange={(e) => setReleaseNotes(e.target.value)}
                  placeholder="Provide the reason for force-releasing these funds..."
                  rows={3}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setReleaseModalOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleForceRelease}
                disabled={!releaseNotes.trim() || releasing}
                className="bg-success hover:bg-success/90 text-success-foreground"
              >
                {releasing ? "Releasing..." : "Force Release"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Freeze Escrow Modal */}
        <Dialog open={freezeModalOpen} onOpenChange={setFreezeModalOpen}>
          <DialogContent className="bg-card border-border">
            <DialogHeader>
              <DialogTitle>Freeze Escrow</DialogTitle>
              <DialogDescription>
                Freeze this escrow
                {selectedEscrow && <> ({escrowSummary(selectedEscrow)})</>}.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="freezeDispute">Dispute *</Label>
                {disputesLoading ? (
                  <p className="text-sm text-muted-foreground">Loading disputes…</p>
                ) : freezeCandidates.length === 0 ? (
                  <p className="text-sm text-muted-foreground" role="status">
                    No dispute was found for this escrow. A dispute has to be opened before it can be frozen.
                  </p>
                ) : (
                  <Select value={freezeDisputeId} onValueChange={setFreezeDisputeId}>
                    <SelectTrigger id="freezeDispute" className="bg-card border-border">
                      <SelectValue placeholder="Choose the dispute" />
                    </SelectTrigger>
                    <SelectContent>
                      {freezeCandidates.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {disputeOptionLabel(d)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="freezeReason">Reason *</Label>
                <Textarea
                  id="freezeReason"
                  value={freezeReason}
                  onChange={(e) => setFreezeReason(e.target.value)}
                  placeholder="Describe the reason for freezing this escrow..."
                  rows={3}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setFreezeModalOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleFreeze}
                disabled={!freezeReason.trim() || !freezeDisputeId.trim() || freezing}
                className="bg-warning hover:bg-warning/90 text-warning-foreground"
              >
                {freezing ? "Freezing..." : "Freeze Escrow"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Unfreeze Escrow Modal */}
        <Dialog open={unfreezeModalOpen} onOpenChange={setUnfreezeModalOpen}>
          <DialogContent className="bg-card border-border">
            <DialogHeader>
              <DialogTitle>Unfreeze Escrow</DialogTitle>
              <DialogDescription>
                Are you sure you want to unfreeze this escrow
                {selectedEscrow && <> ({escrowSummary(selectedEscrow)})</>}?
                {selectedEscrow?.disputeId && " It is linked to a dispute."}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setUnfreezeModalOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleUnfreeze}
                disabled={unfreezing}
                className="bg-info hover:bg-info/90 text-info-foreground"
              >
                {unfreezing ? "Unfreezing..." : "Unfreeze Escrow"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AdminLayout>
  );
}
