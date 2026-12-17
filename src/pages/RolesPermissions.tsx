import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { StatusBadge, type StatusBadgeProps } from "@/components/ui/StatusBadge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Plus,
  MoreHorizontal,
  Edit,
  Copy,
  Trash2,
  Shield,
  Users,
  Save,
  X,
  Search,
  AlertTriangle,
  Lock,
  Loader2,
  ShieldOff,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  useListAdmins,
  useRevokeAdminRole,
  useGetRoleDefinitions,
  useCreateRoleDefinition,
  useUpdateRoleDefinition,
  useDeleteRoleDefinition,
} from "@/hooks/admin/useAdminAccounts";
import { CreateAdminModal } from "@/components/admin/CreateAdminModal";
import { UpdateAdminStatusModal } from "@/components/admin/UpdateAdminStatusModal";
import { AssignRoleModal } from "@/components/admin/AssignRoleModal";
import type { AdminAccount, RoleDefinition } from "@/services/networks/graphql/admin";
import { friendlyErrorMessage } from "@/lib/graphqlErrors";
import { useAdminAuth } from "@/hooks/auth/useAdminAuth";
import { canResetTwoFactor } from "@/lib/adminSecurity";
import { TwoFactorBadge } from "@/components/admin/TwoFactorBadge";
import { ResetTwoFactorDialog } from "@/components/admin/ResetTwoFactorDialog";

const resources = [
  { id: "users", label: "Users" },
  { id: "escrow", label: "Escrow" },
  { id: "disputes", label: "Disputes" },
  { id: "communities", label: "Communities" },
  { id: "associations", label: "Associations" },
  { id: "vendors", label: "Vendors" },
  { id: "marketplace", label: "Marketplace" },
  { id: "groups_messaging", label: "Groups & Messaging" },
  { id: "events", label: "Events" },
  { id: "reports", label: "Reports" },
  { id: "settings", label: "Settings" },
  { id: "audit_logs", label: "Audit Logs" },
];

const actions = ["view", "create", "edit", "delete", "approve", "export"];

/**
 * Converts a flat string[] of permissions from the API (e.g. ["users:view", "disputes:edit"])
 * into the resource/action matrix this component uses internally.
 * Unrecognised permission strings that don't match "resource:action" are ignored.
 */
function buildPermissionMatrix(
  permissionStrings: string[]
): Record<string, Record<string, boolean>> {
  const matrix: Record<string, Record<string, boolean>> = {};
  resources.forEach((r) => {
    matrix[r.id] = {};
    actions.forEach((a) => {
      matrix[r.id][a] = false;
    });
  });
  permissionStrings.forEach((p) => {
    const [resource, action] = p.split(":");
    if (resource && action && matrix[resource] && actions.includes(action)) {
      matrix[resource][action] = true;
    }
  });
  return matrix;
}

const emptyPermissionMatrix = buildPermissionMatrix([]);

export default function RolesPermissions() {
  const { toast } = useToast();
  const { t } = useTranslation();
  const { hasPlatformRole, adminProfile, userEmail } = useAdminAuth();
  const [resetTwoFactorTarget, setResetTwoFactorTarget] = useState<{ id: string; email: string } | null>(null);
  const [activeTab, setActiveTab] = useState("roles");
  const [selectedRole, setSelectedRole] = useState<RoleDefinition | null>(null);
  const [selectedAdmin, setSelectedAdmin] = useState<AdminAccount | null>(null);
  const [permissions, setPermissions] = useState<
    Record<string, Record<string, boolean>>
  >(emptyPermissionMatrix);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [createAdminOpen, setCreateAdminOpen] = useState(false);
  const [updateStatusOpen, setUpdateStatusOpen] = useState(false);
  const [assignRoleOpen, setAssignRoleOpen] = useState(false);
  const [revokeRoleOpen, setRevokeRoleOpen] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [searchFilter, setSearchFilter] = useState("");
  const [adminSearchFilter, setAdminSearchFilter] = useState("");
  // Controlled inputs for the Edit Role dialog
  const [editRoleName, setEditRoleName] = useState("");
  const [editRoleDescription, setEditRoleDescription] = useState("");
  // Controlled inputs for the Create Role dialog.
  // This is the SYSTEM_ADMIN console (route guarded by RequireSystemAdmin), so
  // every role created here is platform-wide (GLOBAL). Scope is a domain binding,
  // not an RBAC choice, so it is not surfaced as an option here.
  const [createRoleOpen, setCreateRoleOpen] = useState(false);
  const [createRoleName, setCreateRoleName] = useState("");
  const [createRoleDescription, setCreateRoleDescription] = useState("");

  // Role definitions from backend
  const { data: roleDefsData, loading: roleDefsLoading, refetch: refetchRoles } = useGetRoleDefinitions();
  const rolesData: RoleDefinition[] = roleDefsData?.getRoleDefinitions?.roles ?? [];
  const filteredRoles = rolesData.filter(r =>
    !searchFilter || r.name.toLowerCase().includes(searchFilter.toLowerCase())
  );

  // Admin accounts queries
  const {
    data: adminsData,
    loading: adminsLoading,
    refetch: refetchAdmins,
  } = useListAdmins(50);
  const admins = adminsData?.listAdmins?.admins ?? [];

  const [revokeRoleMutation] = useRevokeAdminRole();
  const [createRoleDefinition, { loading: creatingRole }] = useCreateRoleDefinition();
  const [updateRoleDefinition, { loading: updatingRole }] = useUpdateRoleDefinition();
  const [deleteRoleDefinition, { loading: deletingRole }] = useDeleteRoleDefinition();

  const resetCreateRoleForm = () => {
    setCreateRoleName("");
    setCreateRoleDescription("");
  };

  const handleCreateRole = async () => {
    const name = createRoleName.trim();
    if (!name) return;
    try {
      const result = await createRoleDefinition({
        variables: {
          input: {
            name,
            description: createRoleDescription.trim() || undefined,
            // System-admin console → roles are always platform-wide.
            scopeType: "GLOBAL",
            scopeId: "",
            permissions: [],
          },
        },
      });
      if (result.data?.createRoleDefinition?.success) {
        toast({
          title: "Role created",
          description: `"${name}" was created. Set its permissions below.`,
        });
        setCreateRoleOpen(false);
        resetCreateRoleForm();
        // Refetch, then jump straight into the permission matrix for the new role.
        const refetched = await refetchRoles();
        const created = refetched.data?.getRoleDefinitions?.roles?.find(
          (r) => r.name === name && r.scopeType === "GLOBAL"
        );
        if (created) selectRole(created);
      } else {
        toast({
          title: "Error",
          description: result.data?.createRoleDefinition?.message || "Failed to create role",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: friendlyErrorMessage(error),
        variant: "destructive",
      });
    }
  };

  const selectRole = (role: RoleDefinition) => {
    setSelectedRole(role);
    setPermissions(buildPermissionMatrix(role.permissions));
    setActiveTab("permissions");
  };

  const filteredAdmins = admins.filter((admin: AdminAccount) =>
    admin.email.toLowerCase().includes(adminSearchFilter.toLowerCase()) ||
    admin.adminType.toLowerCase().includes(adminSearchFilter.toLowerCase())
  );

  const handleRevokeRole = async () => {
    if (!selectedAdmin || !selectedRoleId) return;

    try {
      const result = await revokeRoleMutation({
        variables: { roleAssignmentId: selectedRoleId },
      });
      if (result.data?.revokeAdminRole?.success) {
        toast({
          title: "Role Revoked",
          description: "Role has been revoked successfully.",
        });
        await refetchAdmins();
        setRevokeRoleOpen(false);
      }
    } catch (error) {
      toast({
        title: "Error",
        description: friendlyErrorMessage(error),
        variant: "destructive",
      });
    }
  };

  const togglePermission = (resource: string, action: string) => {
    setPermissions((prev) => ({
      ...prev,
      [resource]: {
        ...prev[resource],
        [action]: !prev[resource]?.[action],
      },
    }));
  };

  const toggleAllForResource = (resource: string) => {
    const allEnabled = actions.every((a) => permissions[resource]?.[a]);
    setPermissions((prev) => ({
      ...prev,
      [resource]: actions.reduce(
        (acc, a) => ({ ...acc, [a]: !allEnabled }),
        {}
      ),
    }));
  };

  const toggleAllForAction = (action: string) => {
    const allEnabled = resources.every((r) => permissions[r.id]?.[action]);
    setPermissions((prev) => {
      const newPerms = { ...prev };
      resources.forEach((r) => {
        newPerms[r.id] = { ...newPerms[r.id], [action]: !allEnabled };
      });
      return newPerms;
    });
  };

  const handleSave = async () => {
    if (!selectedRole) return;
    // Flatten the permission matrix back into "resource:action" strings
    const permissionStrings: string[] = [];
    resources.forEach((r) => {
      actions.forEach((a) => {
        if (permissions[r.id]?.[a]) {
          permissionStrings.push(`${r.id}:${a}`);
        }
      });
    });
    try {
      const result = await updateRoleDefinition({
        variables: {
          input: {
            roleId: selectedRole.id,
            name: selectedRole.name,
            description: selectedRole.description,
            permissions: permissionStrings,
          },
        },
      });
      if (result.data?.updateRoleDefinition) {
        toast({
          title: "Permissions saved",
          description: `Updated permissions for ${selectedRole.name}`,
        });
        await refetchRoles();
      } else {
        toast({
          title: "Error",
          description: "Failed to save permissions",
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: friendlyErrorMessage(error),
        variant: "destructive",
      });
    }
  };

  const filteredResources = resources.filter((r) =>
    r.label.toLowerCase().includes(searchFilter.toLowerCase())
  );

  const getStatusVariant = (status: string): StatusBadgeProps["variant"] => {
    switch (status) {
      case "ACTIVE":
        return "active";
      case "SUSPENDED":
        return "error";
      case "INACTIVE":
      default:
        return "inactive";
    }
  };

  return (
    <AdminLayout>
      <div className="p-0 sm:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-foreground">
              {t("roles.title")}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Define and manage access control for all admin types
            </p>
          </div>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="bg-secondary/50 border border-border h-auto w-full flex-wrap lg:flex-nowrap justify-start sm:w-auto">
            <TabsTrigger
              value="roles"
              className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              <Shield className="w-4 h-4" />
              Roles Overview
            </TabsTrigger>
            <TabsTrigger
              value="admins"
              className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
            >
              <Lock className="w-4 h-4" />
              Admin Accounts
            </TabsTrigger>
            <TabsTrigger
              value="permissions"
              className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              disabled={!selectedRole}
            >
              <Users className="w-4 h-4" />
              Permissions Matrix
              {selectedRole && (
                <Badge variant="secondary" className="ml-2 bg-primary/20 text-primary">
                  {selectedRole.name}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>

          {/* Roles Tab */}
          <TabsContent value="roles" className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search roles..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="pl-10 bg-secondary border-border"
                />
              </div>
              <Button
                className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={() => {
                  resetCreateRoleForm();
                  setCreateRoleOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                {t("roles.createRole")}
              </Button>
            </div>
            <div className="table-container overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-muted-foreground">
                      Role Name
                    </TableHead>
                    <TableHead className="text-muted-foreground">
                      Description
                    </TableHead>
                    <TableHead className="text-muted-foreground">
                      Scope
                    </TableHead>
                    <TableHead className="text-muted-foreground">
                      Permissions
                    </TableHead>
                    <TableHead className="text-muted-foreground text-right">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roleDefsLoading && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                        Loading roles...
                      </TableCell>
                    </TableRow>
                  )}
                  {!roleDefsLoading && filteredRoles.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                        No roles found.
                      </TableCell>
                    </TableRow>
                  )}
                  {filteredRoles.map((role) => (
                    <TableRow
                      key={role.id}
                      className="border-border hover:bg-secondary/50 cursor-pointer"
                      onClick={() => selectRole(role)}
                    >
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{role.name}</span>
                          {role.isSystem && (
                            <Badge
                              variant="outline"
                              className="text-xs bg-info/20 text-info border-info/30"
                            >
                              System
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {role.description ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="bg-secondary">
                          {role.scopeType}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {role.permissions.length} permissions
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            asChild
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={t("common.actions")}>
                              <MoreHorizontal className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="end"
                            className="bg-popover border-border"
                          >
                            <DropdownMenuItem
                              className="gap-2"
                              onClick={() => {
                                setSelectedRole(role);
                                setEditRoleName(role.name);
                                setEditRoleDescription(role.description ?? "");
                                setEditDialogOpen(true);
                              }}
                            >
                              <Edit className="w-4 h-4" /> Edit Role
                            </DropdownMenuItem>
                            <DropdownMenuItem className="gap-2">
                              <Copy className="w-4 h-4" /> Duplicate
                            </DropdownMenuItem>
                            {!role.isSystem && (
                              <DropdownMenuItem
                                className="gap-2 text-destructive"
                                onClick={() => {
                                  setSelectedRole(role);
                                  setDeleteDialogOpen(true);
                                }}
                              >
                                <Trash2 className="w-4 h-4" /> Delete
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

            {/* Rules Notice */}
            <div className="glass rounded-lg p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-warning flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium text-foreground">Important Rules</p>
                <ul className="text-muted-foreground mt-1 space-y-1">
                  <li>• At least one System Admin must exist at all times</li>
                  <li>• Audit Logs permissions require Super Admin approval</li>
                  <li>• All role changes are logged for compliance</li>
                </ul>
              </div>
            </div>
          </TabsContent>

          {/* Admin Accounts Tab */}
          <TabsContent value="admins" className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search by email or type..."
                  value={adminSearchFilter}
                  onChange={(e) => setAdminSearchFilter(e.target.value)}
                  className="pl-10 bg-secondary border-border"
                />
              </div>
              <Button
                className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={() => setCreateAdminOpen(true)}
              >
                <Plus className="w-4 h-4" />
                Create Admin Account
              </Button>
            </div>

            {adminsLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div className="table-container overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="text-muted-foreground">Email</TableHead>
                      <TableHead className="text-muted-foreground">Type</TableHead>
                      <TableHead className="text-muted-foreground">Status</TableHead>
                      <TableHead className="text-muted-foreground">Roles</TableHead>
                      <TableHead className="text-muted-foreground">{t("adminSecurity.twoFactor.columnTitle")}</TableHead>
                      <TableHead className="text-muted-foreground">Created</TableHead>
                      <TableHead className="text-muted-foreground text-right">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAdmins.map((admin: AdminAccount) => (
                      <TableRow
                        key={admin.id}
                        className="border-border hover:bg-secondary/50"
                      >
                        <TableCell className="font-medium">{admin.email}</TableCell>
                        <TableCell>{admin.adminType}</TableCell>
                        <TableCell>
                          <StatusBadge variant={getStatusVariant(admin.status)}>
                            {admin.status}
                          </StatusBadge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1 flex-wrap">
                            {admin.roles && admin.roles.length > 0 ? (
                              admin.roles.map((role) => (
                                <Badge
                                  key={role.id}
                                  variant="secondary"
                                  className="text-xs"
                                >
                                  {role.roleType}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-muted-foreground text-sm">
                                —
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <TwoFactorBadge method={admin.twoFactorMethod} />
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {admin.createdAt
                            ? new Date(admin.createdAt).toLocaleDateString()
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                aria-label={t("common.actions")}
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="end"
                              className="bg-popover border-border"
                            >
                              <DropdownMenuItem
                                className="gap-2"
                                onClick={() => {
                                  setSelectedAdmin(admin);
                                  setUpdateStatusOpen(true);
                                }}
                              >
                                <Edit className="w-4 h-4" /> Update Status
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="gap-2"
                                onClick={() => {
                                  setSelectedAdmin(admin);
                                  setAssignRoleOpen(true);
                                }}
                              >
                                <Plus className="w-4 h-4" /> Assign Role
                              </DropdownMenuItem>
                              {canResetTwoFactor({
                                hasPlatformRole,
                                target: admin,
                                me: { adminId: adminProfile?.id, email: userEmail },
                              }) && (
                                <DropdownMenuItem
                                  className="gap-2"
                                  onClick={() => setResetTwoFactorTarget({ id: admin.id, email: admin.email })}
                                >
                                  <ShieldOff className="w-4 h-4" /> {t("adminSecurity.admins.reset")}
                                </DropdownMenuItem>
                              )}
                              {admin.roles && admin.roles.length > 0 && (
                                <DropdownMenuItem
                                  className="gap-2 text-destructive"
                                  onClick={() => {
                                    setSelectedAdmin(admin);
                                    setSelectedRoleId(admin.roles[0].id);
                                    setRevokeRoleOpen(true);
                                  }}
                                >
                                  <X className="w-4 h-4" /> Revoke Role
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
            )}
          </TabsContent>

          {/* Permissions Tab */}
          <TabsContent value="permissions" className="space-y-4">
            {selectedRole && (
              <>
                {/* Toolbar */}
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="relative w-full sm:max-w-xs">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        placeholder="Filter resources..."
                        value={searchFilter}
                        onChange={(e) => setSearchFilter(e.target.value)}
                        className="pl-10 bg-secondary border-border"
                      />
                    </div>
                    <Badge variant="outline" className="bg-secondary/50">
                      Editing: {selectedRole.name}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap lg:flex-nowrap items-center gap-2">
                    <Button
                      variant="outline"
                      className="gap-2"
                      onClick={() => setActiveTab("roles")}
                    >
                      <X className="w-4 h-4" />
                      Discard
                    </Button>
                    <Button
                      className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
                      onClick={handleSave}
                      disabled={updatingRole || !!selectedRole?.isSystem}
                    >
                      {updatingRole ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      Save Changes
                    </Button>
                  </div>
                </div>

                {/* Permissions Matrix */}
                <div className="table-container overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead className="text-muted-foreground min-w-[180px] sticky left-0 bg-card">
                          Resource
                        </TableHead>
                        {actions.map((action) => (
                          <TableHead
                            key={action}
                            className="text-center text-muted-foreground capitalize min-w-[100px]"
                          >
                            <div className="flex flex-col items-center gap-1">
                              <span>{action}</span>
                              <Checkbox
                                checked={resources.every(
                                  (r) => permissions[r.id]?.[action]
                                )}
                                onCheckedChange={() =>
                                  toggleAllForAction(action)
                                }
                                className="data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                              />
                            </div>
                          </TableHead>
                        ))}
                        <TableHead className="text-center text-muted-foreground min-w-[80px]">
                          All
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredResources.map((resource) => {
                        const allEnabled = actions.every(
                          (a) => permissions[resource.id]?.[a]
                        );
                        const isRestricted =
                          resource.id === "settings" ||
                          resource.id === "audit_logs";

                        return (
                          <TableRow
                            key={resource.id}
                            className="border-border hover:bg-secondary/50"
                          >
                            <TableCell className="font-medium sticky left-0 bg-card">
                              <div className="flex items-center gap-2">
                                {resource.label}
                                {isRestricted && (
                                  <Badge
                                    variant="outline"
                                    className="text-xs bg-warning/20 text-warning border-warning/30"
                                  >
                                    Restricted
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                            {actions.map((action) => (
                              <TableCell key={action} className="text-center">
                                <Checkbox
                                  checked={
                                    permissions[resource.id]?.[action] || false
                                  }
                                  onCheckedChange={() =>
                                    togglePermission(resource.id, action)
                                  }
                                  className="data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                                />
                              </TableCell>
                            ))}
                            <TableCell className="text-center">
                              <Checkbox
                                checked={allEnabled}
                                onCheckedChange={() =>
                                  toggleAllForResource(resource.id)
                                }
                                className="data-[state=checked]:bg-success data-[state=checked]:border-success"
                              />
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Legend */}
                <div className="flex items-center gap-6 text-sm text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      checked
                      className="data-[state=checked]:bg-primary data-[state=checked]:border-primary h-4 w-4"
                      disabled
                    />
                    <span>Permission granted</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox className="h-4 w-4" disabled />
                    <span>Permission denied</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className="text-xs bg-warning/20 text-warning border-warning/30"
                    >
                      Restricted
                    </Badge>
                    <span>Requires Super Admin</span>
                  </div>
                </div>
              </>
            )}
          </TabsContent>
        </Tabs>

        {/* Create Role Dialog */}
        <Dialog
          open={createRoleOpen}
          onOpenChange={(open) => {
            setCreateRoleOpen(open);
            if (!open) resetCreateRoleForm();
          }}
        >
          <DialogContent className="bg-card border-border">
            <DialogHeader>
              <DialogTitle>{t("roles.createRole")}</DialogTitle>
              <DialogDescription>
                Create a new role, then set its permissions in the matrix.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Role Name</Label>
                <Input
                  value={createRoleName}
                  onChange={(e) => setCreateRoleName(e.target.value)}
                  placeholder="e.g. Finance Reviewer"
                  className="bg-secondary border-border"
                  disabled={creatingRole}
                />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Input
                  value={createRoleDescription}
                  onChange={(e) => setCreateRoleDescription(e.target.value)}
                  placeholder="Optional"
                  className="bg-secondary border-border"
                  disabled={creatingRole}
                />
              </div>
              <div className="space-y-2">
                <Label>Scope</Label>
                <div className="flex items-center gap-2 rounded-md border border-border bg-secondary/50 px-3 py-2">
                  <Shield className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm text-foreground">Platform-wide</span>
                  <span className="text-xs text-muted-foreground">
                    (applies across the entire platform)
                  </span>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setCreateRoleOpen(false)}
                disabled={creatingRole}
              >
                Cancel
              </Button>
              <Button
                disabled={creatingRole || !createRoleName.trim()}
                onClick={handleCreateRole}
              >
                {creatingRole && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t("roles.createRole")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit Role Dialog */}
        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent className="bg-card border-border">
            <DialogHeader>
              <DialogTitle>Edit Role</DialogTitle>
              <DialogDescription>Update role name and description</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Role Name</Label>
                <Input
                  value={editRoleName}
                  onChange={(e) => setEditRoleName(e.target.value)}
                  className="bg-secondary border-border"
                  disabled={updatingRole}
                />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Input
                  value={editRoleDescription}
                  onChange={(e) => setEditRoleDescription(e.target.value)}
                  className="bg-secondary border-border"
                  disabled={updatingRole}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setEditDialogOpen(false)}
                disabled={updatingRole}
              >
                Cancel
              </Button>
              <Button
                disabled={updatingRole || !editRoleName.trim()}
                onClick={async () => {
                  if (!selectedRole) return;
                  try {
                    const result = await updateRoleDefinition({
                      variables: {
                        input: {
                          roleId: selectedRole.id,
                          name: editRoleName.trim(),
                          description: editRoleDescription.trim() || undefined,
                          permissions: selectedRole.permissions,
                        },
                      },
                    });
                    if (result.data?.updateRoleDefinition) {
                      toast({ title: "Role updated", description: `"${editRoleName.trim()}" has been updated.` });
                      await refetchRoles();
                      setEditDialogOpen(false);
                    } else {
                      toast({ title: "Error", description: "Failed to update role", variant: "destructive" });
                    }
                  } catch (error) {
                    toast({ title: "Error", description: friendlyErrorMessage(error), variant: "destructive" });
                  }
                }}
              >
                {updatingRole && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Changes
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete Role Dialog */}
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogContent className="bg-card border-border">
            <DialogHeader>
              <DialogTitle>Delete Role</DialogTitle>
              <DialogDescription>
                Are you sure you want to delete "{selectedRole?.name}"? This
                action cannot be undone.
                {selectedRole && !selectedRole.isSystem && (
                  <span className="block mt-2 text-warning">
                    Warning: Any users assigned to this role will lose its permissions.
                  </span>
                )}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setDeleteDialogOpen(false)}
                disabled={deletingRole}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={deletingRole}
                onClick={async () => {
                  if (!selectedRole) return;
                  try {
                    const result = await deleteRoleDefinition({
                      variables: { roleId: selectedRole.id },
                    });
                    if (result.data?.deleteRoleDefinition) {
                      toast({ title: "Role deleted", description: `"${selectedRole.name}" has been deleted.`, variant: "destructive" });
                      await refetchRoles();
                      setDeleteDialogOpen(false);
                      setSelectedRole(null);
                    } else {
                      toast({ title: "Error", description: "Failed to delete role", variant: "destructive" });
                    }
                  } catch (error) {
                    toast({ title: "Error", description: friendlyErrorMessage(error), variant: "destructive" });
                  }
                }}
              >
                {deletingRole && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Delete Role
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modals */}
        <CreateAdminModal
          isOpen={createAdminOpen}
          admins={admins}
          onClose={() => setCreateAdminOpen(false)}
          onSuccess={() => {
            refetchAdmins();
          }}
        />

        <UpdateAdminStatusModal
          admin={selectedAdmin}
          isOpen={updateStatusOpen}
          onClose={() => setUpdateStatusOpen(false)}
          onSuccess={() => {
            refetchAdmins();
            setSelectedAdmin(null);
          }}
        />

        <ResetTwoFactorDialog
          target={resetTwoFactorTarget}
          onClose={() => setResetTwoFactorTarget(null)}
          onDone={() => refetchAdmins()}
        />

        <AssignRoleModal
          admin={selectedAdmin}
          isOpen={assignRoleOpen}
          onClose={() => setAssignRoleOpen(false)}
          onSuccess={() => {
            refetchAdmins();
            setSelectedAdmin(null);
          }}
        />

        {/* Revoke Role Dialog */}
        <Dialog open={revokeRoleOpen} onOpenChange={setRevokeRoleOpen}>
          <DialogContent className="bg-card border-border">
            <DialogHeader>
              <DialogTitle>Revoke Role</DialogTitle>
              <DialogDescription>
                Are you sure you want to revoke this role from{" "}
                {selectedAdmin?.email}?
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setRevokeRoleOpen(false)}
              >
                Cancel
              </Button>
              <Button variant="destructive" onClick={handleRevokeRole}>
                Revoke Role
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AdminLayout>
  );
}
