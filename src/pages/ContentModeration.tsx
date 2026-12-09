import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useUserLabels } from "@/hooks/useUserLabels";
import { isPersonResourceType } from "@/lib/userLabel";
import {
  useGetReports,
  useUpdateReportStatus,
  useAdminRemoveContent,
  useBulkRemoveContent,
} from "@/hooks/admin";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { SectionTabs } from "@/components/layout/SectionTabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { friendlyErrorMessage, throwIfGraphQLErrors } from "@/lib/graphqlErrors";
import {
  Search,
  CheckSquare,
  Eye,
  Check,
  X,
  Flag,
  MoreHorizontal,
  Download,
  ChevronDown,
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  Image as ImageIcon,
  FileText,
  User,
  Users,
} from "lucide-react";

interface ReportItem {
  id: string;
  /** Null when the reporter is unknown (their account was erased). */
  reporterId?: string | null;
  targetType: string;
  targetId: string;
  reason: string;
  description?: string | null;
  status: string;
  createdAt: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  resolutionNotes?: string | null;
}

/**
 * The queue is backed by moderation cases. These are the only values the
 * gateway's `ReportStatus` / `TargetType` enums accept — a filter value outside
 * them makes the whole query fail, so the filters are built from these lists.
 */
const REPORT_STATUSES = ["OPEN", "UNDER_REVIEW", "RESOLVED", "DISMISSED"] as const;
const REPORT_KINDS = ["POST", "COMMENT", "USER", "COMMUNITY", "ASSOCIATION"] as const;
/** A case is still open (an admin can resolve or dismiss it) in these states. */
const OPEN_REPORT_STATUSES = new Set<string>(["OPEN", "UNDER_REVIEW"]);

const STATUS_BADGE: Record<string, "active" | "warning" | "inactive" | "error" | "pending" | "info"> = {
  OPEN: "pending",
  UNDER_REVIEW: "info",
  RESOLVED: "active",
  DISMISSED: "inactive",
};

export default function ContentModeration() {
  const { toast } = useToast();
  const { t } = useTranslation();
  const targetTypeToLabel = (targetType: string) =>
    t(`content.queue.kind.${targetType}`, { defaultValue: targetType });
  const reportStatusToDisplay = (status: string) =>
    t(`content.queue.status.${status}`, { defaultValue: status });
  const [searchQuery, setSearchQuery] = useState("");
  const [contentTypeFilter, setContentTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedContent, setSelectedContent] = useState<string[]>([]);
  const [selectedItem, setSelectedItem] = useState<ReportItem | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Modal states
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [isFlagModalOpen, setIsFlagModalOpen] = useState(false);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);

  // Form states
  const [approveNote, setApproveNote] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [flagReason, setFlagReason] = useState("");
  const [flagSeverity, setFlagSeverity] = useState("Medium");
  const [bulkAction, setBulkAction] = useState("Approve");
  const [bulkNote, setBulkNote] = useState("");

  // The filter values ARE the GraphQL enum values ("all" = no filter).
  const gqlStatus = statusFilter === "all" ? undefined : statusFilter;
  const gqlTargetType = contentTypeFilter === "all" ? undefined : contentTypeFilter;

  const { data: reportsData, loading: reportsLoading, refetch: refetchReports } = useGetReports({
    status: gqlStatus,
    targetType: gqlTargetType,
    limit: 50,
    offset: 0,
  });

  const [updateReportStatus, { loading: updatingReport }] = useUpdateReportStatus();
  const [adminRemoveContent] = useAdminRemoveContent();

  const reports: ReportItem[] = useMemo(() => {
    const raw = reportsData?.getReports?.items ?? [];
    if (!searchQuery) return raw;
    const q = searchQuery.toLowerCase();
    return raw.filter((r: ReportItem) =>
      // An id pasted from elsewhere still finds its report, but ids are never shown.
      r.id.toLowerCase() === q ||
      r.targetId.toLowerCase() === q ||
      r.reason.toLowerCase().includes(q) ||
      (r.description ?? "").toLowerCase().includes(q)
    );
  }, [reportsData, searchQuery]);

  // Reporters, reviewers and reported USERS arrive as bare user ids. Ids are
  // never displayed — resolve each to a name/email ("Unknown user" otherwise).
  const peopleLabels = useUserLabels([
    ...reports.map((r) => r.reporterId),
    ...reports.filter((r) => isPersonResourceType(r.targetType)).map((r) => r.targetId),
    selectedItem?.reviewedBy,
  ]);
  const personOf = (userId?: string | null) =>
    (userId && peopleLabels.get(userId)) || t("common.unknownUser");
  // A reported person is named; reported content is described by its kind
  // (there is no title on a report, and the content id is never shown).
  const targetOf = (r: ReportItem) =>
    isPersonResourceType(r.targetType) ? personOf(r.targetId) : targetTypeToLabel(r.targetType);

  const getStatusBadge = (status: string) => (
    <StatusBadge variant={STATUS_BADGE[status] ?? "inactive"}>{reportStatusToDisplay(status)}</StatusBadge>
  );

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "COMMENT": return <MessageCircle className="h-4 w-4" />;
      case "USER": return <User className="h-4 w-4" />;
      case "COMMUNITY":
      case "ASSOCIATION": return <Users className="h-4 w-4" />;
      default: return <FileText className="h-4 w-4" />;
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedContent(reports.map((r) => r.id));
    } else {
      setSelectedContent([]);
    }
  };

  const handleSelectContent = (contentId: string, checked: boolean) => {
    if (checked) {
      setSelectedContent([...selectedContent, contentId]);
    } else {
      setSelectedContent(selectedContent.filter((id) => id !== contentId));
    }
  };

  const openContentDetail = (item: ReportItem) => {
    setSelectedItem(item);
    setIsDetailOpen(true);
  };

  /**
   * Resolve (action taken) or dismiss (no action needed) one report. A refusal
   * — someone else closed it meanwhile, it no longer exists — comes back as
   * `success: false` (or, under errorPolicy "all", as a resolved error), so the
   * success toast is shown only when the backend says it worked. On failure the
   * dialog stays open with the note intact.
   */
  const decideReport = async (newStatus: "RESOLVED" | "DISMISSED", notes: string): Promise<boolean> => {
    if (!selectedItem) return false;
    try {
      const result = await updateReportStatus({
        variables: { input: { reportId: selectedItem.id, newStatus, notes: notes.trim() || undefined } },
      });
      throwIfGraphQLErrors(result, "updateReportStatus");
      const reply = (result as { data?: { updateReportStatus?: { success?: boolean; message?: string | null } } })
        ?.data?.updateReportStatus;
      if (!reply?.success) {
        toast({ title: "Error", description: reply?.message || t("content.queue.updateFailed"), variant: "destructive" });
        refetchReports();
        return false;
      }
      toast({
        title: "Success",
        description: t(newStatus === "RESOLVED" ? "content.queue.resolved" : "content.queue.dismissed"),
      });
      refetchReports();
      return true;
    } catch (e) {
      toast({ title: "Error", description: friendlyErrorMessage(e), variant: "destructive" });
      return false;
    }
  };

  const handleApprove = async () => {
    if (!(await decideReport("RESOLVED", approveNote))) return;
    setIsApproveModalOpen(false);
    setApproveNote("");
  };

  const handleReject = async () => {
    if (!(await decideReport("DISMISSED", rejectReason))) return;
    setIsRejectModalOpen(false);
    setRejectReason("");
  };

  const handleRemoveContent = async (item: ReportItem) => {
    try {
      await adminRemoveContent({ variables: { contentType: item.targetType, contentId: item.targetId, reason: flagReason || "Admin removal" } });
      toast({ title: "Success", description: "Content removed." });
      refetchReports();
    } catch (e) {
      toast({ title: "Error", description: friendlyErrorMessage(e), variant: "destructive" });
    }
    setIsFlagModalOpen(false);
    setFlagReason("");
  };

  const handleFlag = () => {
    if (selectedItem) handleRemoveContent(selectedItem);
  };

  const handleBulkAction = () => {
    toast({ title: "Success", description: `Bulk ${bulkAction.toLowerCase()} completed for ${selectedContent.length} items.` });
    setIsBulkModalOpen(false);
    setBulkNote("");
    setSelectedContent([]);
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t('content.title')}</h1>
          <p className="text-muted-foreground">
            {t('content.searchPlaceholder')}
          </p>
        </div>

        <SectionTabs section="moderation" labelKey="nav.moderation" />

        {/* Top Bar */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-1 items-center gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by reason or description..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" disabled={selectedContent.length === 0}>
                  Bulk Actions <ChevronDown className="ml-2 h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="bg-popover">
                <DropdownMenuItem onClick={() => { setBulkAction("Approve"); setIsBulkModalOpen(true); }}>
                  Bulk Approve
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => { setBulkAction("Reject"); setIsBulkModalOpen(true); }}>
                  Bulk Reject
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => { setBulkAction("Flag"); setIsBulkModalOpen(true); }}>
                  Bulk Flag
                </DropdownMenuItem>
                <DropdownMenuItem>Bulk Export</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button onClick={() => setIsBulkModalOpen(true)} disabled={selectedContent.length === 0}>
              <CheckSquare className="mr-2 h-4 w-4" />
              Bulk Approve/Reject
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-4 p-4 bg-card rounded-lg border">
          <div className="space-y-1">
            <Label className="text-xs">{t("content.contentType")}</Label>
            <Select value={contentTypeFilter} onValueChange={setContentTypeFilter}>
              <SelectTrigger className="w-[150px]" aria-label={t("content.contentType")}>
                <SelectValue placeholder={t("content.queue.allKinds")} />
              </SelectTrigger>
              <SelectContent className="bg-popover">
                <SelectItem value="all">{t("content.queue.allKinds")}</SelectItem>
                {REPORT_KINDS.map((kind) => (
                  <SelectItem key={kind} value={kind}>{targetTypeToLabel(kind)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">{t("content.queue.status_label")}</Label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[160px]" aria-label={t("content.queue.status_label")}>
                <SelectValue placeholder={t("content.queue.allStatuses")} />
              </SelectTrigger>
              <SelectContent className="bg-popover">
                <SelectItem value="all">{t("content.queue.allStatuses")}</SelectItem>
                {REPORT_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>{reportStatusToDisplay(status)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button variant="outline" size="sm" className="mt-5" onClick={() => {
            setContentTypeFilter("all");
            setStatusFilter("all");
          }}>
            Clear Filters
          </Button>
        </div>

        {/* Table */}
        <div className="rounded-lg border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">
                  <Checkbox
                    checked={reports.length > 0 && selectedContent.length === reports.length}
                    onCheckedChange={handleSelectAll}
                  />
                </TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Reporter</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Reported</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reportsLoading && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    Loading reports...
                  </TableCell>
                </TableRow>
              )}
              {!reportsLoading && reports.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    No reports found.
                  </TableCell>
                </TableRow>
              )}
              {reports.map((item) => {
                const displayType = targetTypeToLabel(item.targetType);
                return (
                <TableRow key={item.id}>
                  <TableCell>
                    <Checkbox
                      checked={selectedContent.includes(item.id)}
                      onCheckedChange={(checked) => handleSelectContent(item.id, checked as boolean)}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {getTypeIcon(item.targetType)}
                      <span>{displayType}</span>
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[200px] truncate">{item.reason}</TableCell>
                  <TableCell className="text-sm max-w-[160px] truncate">{personOf(item.reporterId)}</TableCell>
                  <TableCell className="text-sm max-w-[160px] truncate">
                    {targetOf(item)}
                  </TableCell>
                  <TableCell>{getStatusBadge(item.status)}</TableCell>
                  <TableCell className="text-sm">{new Date(item.createdAt).toLocaleDateString()}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="icon" aria-label={t('common.view')} onClick={() => openContentDetail(item)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      {OPEN_REPORT_STATUSES.has(item.status) && (
                        <>
                          <Button variant="ghost" size="icon" aria-label={t("content.queue.resolveTitle")} onClick={() => { setSelectedItem(item); setIsApproveModalOpen(true); }}>
                            <Check className="h-4 w-4 text-success" />
                          </Button>
                          <Button variant="ghost" size="icon" aria-label={t("content.queue.dismissTitle")} onClick={() => { setSelectedItem(item); setIsRejectModalOpen(true); }}>
                            <X className="h-4 w-4 text-destructive" />
                          </Button>
                        </>
                      )}
                      <Button variant="ghost" size="icon" aria-label="Remove content" onClick={() => { setSelectedItem(item); setIsFlagModalOpen(true); }}>
                        <Flag className="h-4 w-4 text-warning" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {/* Content Detail Sheet */}
        <Sheet open={isDetailOpen} onOpenChange={setIsDetailOpen}>
          <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
            {selectedItem && (
              <>
                <SheetHeader>
                  <SheetTitle className="flex items-center gap-3">
                    {getTypeIcon(selectedItem.targetType)}
                    {targetTypeToLabel(selectedItem.targetType)} Report
                  </SheetTitle>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    {getStatusBadge(selectedItem.status)}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Reported by <span>{personOf(selectedItem.reporterId)}</span>
                  </p>
                </SheetHeader>

                <div className="flex gap-2 mt-4">
                  {OPEN_REPORT_STATUSES.has(selectedItem.status) && (
                    <>
                      <Button size="sm" onClick={() => { setIsDetailOpen(false); setIsApproveModalOpen(true); }}>
                        <Check className="mr-2 h-4 w-4" /> {t("content.queue.resolve")}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => { setIsDetailOpen(false); setIsRejectModalOpen(true); }}>
                        <X className="mr-2 h-4 w-4" /> {t("content.queue.dismiss")}
                      </Button>
                    </>
                  )}
                  <Button variant="outline" size="sm" onClick={() => { setIsDetailOpen(false); setIsFlagModalOpen(true); }}>
                    <Flag className="mr-2 h-4 w-4" /> Remove Content
                  </Button>
                </div>

                <Tabs defaultValue="overview" className="mt-6">
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger value="audit">Review History</TabsTrigger>
                  </TabsList>

                  <TabsContent value="overview" className="space-y-4 mt-4">
                    <div className="p-4 rounded-lg border bg-card space-y-3">
                      <h4 className="font-semibold">Report Details</h4>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div><span className="text-muted-foreground">Content Type:</span> <span className="ml-2">{targetTypeToLabel(selectedItem.targetType)}</span></div>
                        <div><span className="text-muted-foreground">Status:</span> <span className="ml-2">{reportStatusToDisplay(selectedItem.status)}</span></div>
                        <div><span className="text-muted-foreground">Reported:</span> <span className="ml-2">{new Date(selectedItem.createdAt).toLocaleString()}</span></div>
                        <div className="col-span-2"><span className="text-muted-foreground">Target:</span> <span className="ml-2">{targetOf(selectedItem)}</span></div>
                        <div className="col-span-2"><span className="text-muted-foreground">Reporter:</span> <span className="ml-2">{personOf(selectedItem.reporterId)}</span></div>
                      </div>
                    </div>
                    <div className="p-4 rounded-lg border bg-card space-y-3">
                      <h4 className="font-semibold">Reason &amp; Description</h4>
                      <p className="text-sm font-medium">{selectedItem.reason}</p>
                      {selectedItem.description && (
                        <p className="text-sm text-muted-foreground whitespace-pre-wrap">{selectedItem.description}</p>
                      )}
                    </div>
                    {selectedItem.resolutionNotes && (
                      <div className="p-4 rounded-lg border bg-card space-y-2">
                        <h4 className="font-semibold">Resolution Notes</h4>
                        <p className="text-sm text-muted-foreground">{selectedItem.resolutionNotes}</p>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="audit" className="mt-4 space-y-3">
                    <div className="p-4 rounded-lg border bg-card space-y-2 text-sm">
                      {selectedItem.reviewedAt ? (
                        <>
                          <div><span className="text-muted-foreground">Reviewed at:</span> <span className="ml-2">{new Date(selectedItem.reviewedAt).toLocaleString()}</span></div>
                          {selectedItem.reviewedBy && (
                            <div><span className="text-muted-foreground">Reviewed by:</span> <span className="ml-2">{personOf(selectedItem.reviewedBy)}</span></div>
                          )}
                        </>
                      ) : (
                        <p className="text-muted-foreground">Not yet reviewed.</p>
                      )}
                    </div>
                  </TabsContent>
                </Tabs>
              </>
            )}
          </SheetContent>
        </Sheet>

        {/* Approve Modal */}
        <Dialog open={isApproveModalOpen} onOpenChange={setIsApproveModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("content.queue.resolveTitle")}</DialogTitle>
              <DialogDescription>{t("content.queue.resolveDescription")}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="resolve-note">{t("content.queue.noteLabel")}</Label>
                <Textarea
                  id="resolve-note"
                  value={approveNote}
                  maxLength={2000}
                  onChange={(e) => setApproveNote(e.target.value)}
                  placeholder={t("content.queue.notePlaceholder")}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsApproveModalOpen(false)}>{t("common.cancel")}</Button>
              <Button onClick={handleApprove} disabled={updatingReport}>{t("content.queue.resolve")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Reject Modal */}
        <Dialog open={isRejectModalOpen} onOpenChange={setIsRejectModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("content.queue.dismissTitle")}</DialogTitle>
              <DialogDescription>{t("content.queue.dismissDescription")}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="dismiss-reason">{t("content.queue.dismissReasonLabel")}</Label>
                <Textarea
                  id="dismiss-reason"
                  value={rejectReason}
                  maxLength={2000}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder={t("content.queue.dismissReasonPlaceholder")}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsRejectModalOpen(false)}>{t("common.cancel")}</Button>
              <Button onClick={handleReject} disabled={updatingReport || !rejectReason.trim()}>{t("content.queue.dismiss")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Flag Modal */}
        <Dialog open={isFlagModalOpen} onOpenChange={setIsFlagModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Remove Content</DialogTitle>
              <DialogDescription>
                Remove the reported content from the platform. This action cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Reason for Flagging *</Label>
                <Textarea
                  value={flagReason}
                  onChange={(e) => setFlagReason(e.target.value)}
                  placeholder="Enter reason for flagging..."
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Severity</Label>
                <Select value={flagSeverity} onValueChange={setFlagSeverity}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent className="bg-popover">
                    <SelectItem value="Low">Low</SelectItem>
                    <SelectItem value="Medium">Medium</SelectItem>
                    <SelectItem value="High">High</SelectItem>
                    <SelectItem value="Critical">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsFlagModalOpen(false)}>Cancel</Button>
              <Button variant="destructive" onClick={handleFlag} disabled={!flagReason.trim()}>Remove</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Bulk Moderation Modal */}
        <Dialog open={isBulkModalOpen} onOpenChange={setIsBulkModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Bulk Approve/Reject Content</DialogTitle>
              <DialogDescription>
                Apply action to {selectedContent.length} selected items.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Action *</Label>
                <Select value={bulkAction} onValueChange={setBulkAction}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent className="bg-popover">
                    <SelectItem value="Approve">Approve</SelectItem>
                    <SelectItem value="Reject">Reject</SelectItem>
                    <SelectItem value="Flag">Flag</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Reason / Note {bulkAction !== "Approve" && "*"}</Label>
                <Textarea
                  value={bulkNote}
                  onChange={(e) => setBulkNote(e.target.value)}
                  placeholder={bulkAction === "Approve" ? "Optional note..." : "Required reason..."}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsBulkModalOpen(false)}>Cancel</Button>
              <Button
                onClick={handleBulkAction}
                disabled={bulkAction !== "Approve" && !bulkNote.trim()}
                variant={bulkAction === "Reject" ? "destructive" : "default"}
              >
                Execute Bulk Action
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AdminLayout>
  );
}
