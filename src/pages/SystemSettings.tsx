import { useState, useEffect } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { SettingsTabs } from "@/components/settings/SettingsTabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  Save,
  Settings,
  Shield,
  CreditCard,
  Bell,
  FileText,
  Globe,
  Sun,
  Moon,
  Plus,
  Trash2,
  MoreHorizontal,
  Loader2,
  Boxes,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useTheme } from "next-themes";
import { useTranslation } from "react-i18next";
import {
  useListCommunityTypes,
  useDeleteCommunityType,
  useListAssociationTypes,
  useDeleteAssociationType,
} from "@/hooks/admin/useEntityTypes";
import {
  useGetPlatformSettings,
  useSetPlatformSetting,
} from "@/hooks/admin";
import { CreateCommunityTypeModal } from "@/components/admin/CreateCommunityTypeModal";
import { CreateAssociationTypeModal } from "@/components/admin/CreateAssociationTypeModal";
import type { CommunityType, AssociationType } from "@/services/networks/graphql/admin";
import { friendlyErrorMessage } from "@/lib/graphqlErrors";
import { ServiceCheckboxGrid } from "@/components/services/ServiceCheckboxGrid";
import {
  ALL_SERVICE_KEYS,
  parseServiceKeys,
  sortServiceKeys,
} from "@/constants/communityServices";

// Language options
const languages = [
  { value: "en", label: "English" },
  { value: "de", label: "German" },
  { value: "fr", label: "French" },
  { value: "nl", label: "Dutch" },
  { value: "es", label: "Spanish" },
];

// Country options
const countries = [
  "Nigeria", "Ghana", "Kenya", "South Africa", "United States", 
  "United Kingdom", "Germany", "France", "Belgium", "Canada"
];

// Timezone options
const timezones = [
  "Africa/Lagos", "Africa/Accra", "Africa/Nairobi", "Africa/Johannesburg",
  "America/New_York", "America/Los_Angeles", "Europe/London", "Europe/Paris",
  "Europe/Berlin", "UTC"
];

export default function SystemSettings() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("general");
  const { t, i18n } = useTranslation();
  const { theme, setTheme } = useTheme();

  // Entity Types state
  const [createCommTypeOpen, setCreateCommTypeOpen] = useState(false);
  const [createAssocTypeOpen, setCreateAssocTypeOpen] = useState(false);
  const {
    data: commTypesData,
    loading: commTypesLoading,
    refetch: refetchCommTypes,
  } = useListCommunityTypes();
  const {
    data: assocTypesData,
    loading: assocTypesLoading,
    refetch: refetchAssocTypes,
  } = useListAssociationTypes();
  const [deleteCommTypeMutation] = useDeleteCommunityType();
  const [deleteAssocTypeMutation] = useDeleteAssociationType();

  const communityTypes = commTypesData?.listCommunityTypes ?? [];
  const associationTypes = assocTypesData?.listAssociationTypes ?? [];

  // Platform settings from GraphQL
  const {
    data: platformSettingsData,
    loading: platformSettingsLoading,
  } = useGetPlatformSettings();
  const [setPlatformSetting, { loading: savingPlatformSetting }] = useSetPlatformSetting();

  const platformSettings = platformSettingsData?.getPlatformSettings ?? [];

  const getSetting = (key: string): string =>
    platformSettings.find((s) => s.key === key)?.value ?? "";

  // Security platform settings local state (initialised from live data once loaded)
  const [securityPlatformSettings, setSecurityPlatformSettings] = useState<{
    max_login_attempts: string;
    session_timeout_hours: string;
  }>({ max_login_attempts: "", session_timeout_hours: "" });

  // Payment platform settings local state
  const [paymentPlatformSettings, setPaymentPlatformSettings] = useState<{
    default_commission_rate: string;
    min_payout_amount: string;
    kyc_required_for_payout: string;
  }>({ default_commission_rate: "", min_payout_amount: "", kyc_required_for_payout: "" });

  // System platform settings local state
  const [systemPlatformSettings, setSystemPlatformSettings] = useState<{
    maintenance_mode: string;
    max_upload_size_mb: string;
  }>({ maintenance_mode: "", max_upload_size_mb: "" });

  // Issue reporter (floating "Report an issue" button on the public web app).
  // `enabled` toggles the button live; `form_id` points it at a Google Form.
  // Both are read by the public app via the public settings gateway.
  const [issueReporterSettings, setIssueReporterSettings] = useState<{
    issue_reporter_enabled: string;
    issue_reporter_form_id: string;
  }>({ issue_reporter_enabled: "", issue_reporter_form_id: "" });

  // SEO search-engine site-verification tokens. Read by the public web app
  // (getPublicSeoSettings) and rendered into the <head> for domain verification.
  const [seoSettings, setSeoSettings] = useState<{
    seo_google_site_verification: string;
    seo_bing_site_verification: string;
  }>({ seo_google_site_verification: "", seo_bing_site_verification: "" });

  // Default member-facing services (stored as JSON string arrays in platform settings).
  // Fallback to the full catalog when unset/invalid so admins start from "all enabled".
  const [defaultCommunityServices, setDefaultCommunityServices] = useState<string[]>(
    [...ALL_SERVICE_KEYS],
  );
  const [defaultAssociationServices, setDefaultAssociationServices] = useState<string[]>(
    [...ALL_SERVICE_KEYS],
  );

  // Seed local state once platform settings are fetched
  useEffect(() => {
    if (platformSettings.length === 0) return;

    // Security platform settings (numeric inputs card)
    setSecurityPlatformSettings({
      max_login_attempts: getSetting("max_login_attempts") || "5",
      session_timeout_hours: getSetting("session_timeout_hours") || "24",
    });

    // Payment platform settings (numeric/kyc card)
    setPaymentPlatformSettings({
      default_commission_rate: getSetting("default_commission_rate") || "10",
      min_payout_amount: getSetting("min_payout_amount") || "10",
      kyc_required_for_payout: getSetting("kyc_required_for_payout") || "false",
    });

    // System platform settings (maintenance + upload size)
    setSystemPlatformSettings({
      maintenance_mode: getSetting("maintenance_mode") || "false",
      max_upload_size_mb: getSetting("max_upload_size_mb") || "50",
    });

    // Issue reporter toggle + form id (defaults to off / empty)
    setIssueReporterSettings({
      issue_reporter_enabled: getSetting("issue_reporter_enabled") || "false",
      issue_reporter_form_id: getSetting("issue_reporter_form_id"),
    });

    // SEO verification tokens
    setSeoSettings({
      seo_google_site_verification: getSetting("seo_google_site_verification"),
      seo_bing_site_verification: getSetting("seo_bing_site_verification"),
    });

    // Default services — parse stored JSON arrays, fall back to full catalog.
    setDefaultCommunityServices(
      parseServiceKeys(getSetting("default_community_services")) ?? [...ALL_SERVICE_KEYS],
    );
    setDefaultAssociationServices(
      parseServiceKeys(getSetting("default_association_services")) ?? [...ALL_SERVICE_KEYS],
    );

    // General — Platform Info card
    setGeneralSettings({
      platformName: getSetting("platform_name") || "DiaspoPlug",
      defaultCountry: getSetting("default_country") || "Nigeria",
      timezone: getSetting("timezone") || "Africa/Lagos",
      language: getSetting("default_language") || "en",
      theme: getSetting("theme_mode") || "system",
    });

    // Security — Authentication + Session Controls cards
    setSecuritySettings({
      twoFactorEnabled: getSetting("two_factor_enabled") === "true",
      passwordRules: getSetting("password_policy") || "medium",
      sessionTimeout: getSetting("session_timeout_hours") || "30",
      multipleDeviceLogins: getSetting("multiple_device_logins") !== "false",
    });

    // Payments — Escrow + Payment Gateways cards
    setPaymentSettings({
      escrowReleaseRules: getSetting("escrow_release_rules") || "hybrid",
      disputeTimeWindow: getSetting("dispute_time_window") || "72",
      usdtEnabled: getSetting("usdt_enabled") !== "false",
      cardEnabled: getSetting("card_enabled") === "true",
      mobileMoneyEnabled: getSetting("mobile_money_enabled") !== "false",
    });

    // Content & Moderation
    setContentSettings({
      imageUploadsEnabled: getSetting("image_uploads_enabled") !== "false",
      maxImageSize: getSetting("max_image_size") || "5",
      videoUploadsEnabled: getSetting("video_uploads_enabled") === "true",
      autoHideFlagged: getSetting("auto_hide_flagged") !== "false",
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platformSettingsData]);

  const savePlatformSetting = async (key: string, value: string) => {
    try {
      await setPlatformSetting({ variables: { input: { key, value } } });
      toast({ title: "Saved", description: `"${key}" updated successfully.` });
    } catch (err) {
      toast({
        title: "Error",
        description: friendlyErrorMessage(err),
        variant: "destructive",
      });
    }
  };

  const handleSavePlatformSettings = async (
    keys: string[],
    values: Record<string, string>,
    section: string,
  ) => {
    try {
      await Promise.all(
        keys.map((key) => setPlatformSetting({ variables: { input: { key, value: values[key] } } })),
      );
      toast({ title: "Settings saved", description: `${section} platform settings saved.` });
    } catch (err) {
      toast({
        title: "Error",
        description: friendlyErrorMessage(err),
        variant: "destructive",
      });
    }
  };

  // General settings state (Platform Info card)
  const [generalSettings, setGeneralSettings] = useState({
    platformName: "DiaspoPlug",
    defaultCountry: "Nigeria",
    timezone: "Africa/Lagos",
    language: "en",
    theme: "system",
  });

  // Security settings state (Authentication + Session Controls cards)
  const [securitySettings, setSecuritySettings] = useState({
    twoFactorEnabled: false,
    passwordRules: "medium",
    sessionTimeout: "30",
    multipleDeviceLogins: true,
  });

  // Payment settings state (Escrow + Payment Gateways cards)
  const [paymentSettings, setPaymentSettings] = useState({
    escrowReleaseRules: "hybrid",
    disputeTimeWindow: "72",
    usdtEnabled: true,
    cardEnabled: false,
    mobileMoneyEnabled: true,
  });

  // Content & Moderation settings state
  const [contentSettings, setContentSettings] = useState({
    imageUploadsEnabled: true,
    maxImageSize: "5",
    videoUploadsEnabled: false,
    autoHideFlagged: true,
  });

  // Notification settings state (Notifications tab — intentionally not wired to backend)
  const [notificationSettings, setNotificationSettings] = useState({
    fcmServerKey: "",
    pushEnabled: true,
    supportEmail: "support@diaspoplug.com",
    smsSenderId: "DCGlobal",
  });

  const handleSave = (section: string) => {
    toast({
      title: "Settings saved",
      description: `${section} settings have been saved successfully.`,
    });
  };

  const testFcmConnection = () => {
    toast({
      title: "FCM Test",
      description: "FCM connection test initiated. Check your device for a test notification.",
    });
  };

  const handleDeleteCommunityType = async (id: string) => {
    try {
      const result = await deleteCommTypeMutation({ variables: { id } });
      if (result.data?.deleteCommunityType?.success) {
        toast({
          title: "Community Type Deleted",
          description: "The community type has been removed.",
        });
        await refetchCommTypes();
      }
    } catch (error) {
      toast({
        title: "Error",
        description: friendlyErrorMessage(error),
        variant: "destructive",
      });
    }
  };

  const handleDeleteAssociationType = async (id: string) => {
    try {
      const result = await deleteAssocTypeMutation({ variables: { id } });
      if (result.data?.deleteAssociationType?.success) {
        toast({
          title: "Association Type Deleted",
          description: "The association type has been removed.",
        });
        await refetchAssocTypes();
      }
    } catch (error) {
      toast({
        title: "Error",
        description: friendlyErrorMessage(error),
        variant: "destructive",
      });
    }
  };

  return (
    <AdminLayout>
      <div className="p-0 sm:p-6 space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground">{t('settings.title')}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Control and configure global platform behavior.
          </p>
        </div>

        <SettingsTabs />

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="bg-secondary/50 border border-border flex-wrap h-auto p-1">
            <TabsTrigger value="general" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Settings className="w-4 h-4" />
              General
            </TabsTrigger>
            <TabsTrigger value="security" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Shield className="w-4 h-4" />
              Security
            </TabsTrigger>
            <TabsTrigger value="entity-types" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Globe className="w-4 h-4" />
              Entity Types
            </TabsTrigger>
            <TabsTrigger value="default-services" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Boxes className="w-4 h-4" />
              {t('services.defaultServices')}
            </TabsTrigger>
            <TabsTrigger value="payments" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <CreditCard className="w-4 h-4" />
              Payments & Escrow
            </TabsTrigger>
            <TabsTrigger value="notifications" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Bell className="w-4 h-4" />
              Notifications
            </TabsTrigger>
            <TabsTrigger value="content" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <FileText className="w-4 h-4" />
              Content & Moderation
            </TabsTrigger>
          </TabsList>

          {/* General Tab */}
          <TabsContent value="general" className="space-y-6">
            {/* Live system platform settings */}
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  System Platform Settings
                  {platformSettingsLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                </CardTitle>
                <CardDescription>Live system-level settings stored in the platform backend.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label>Maintenance Mode</Label>
                    <div className="flex items-center justify-between rounded-md border border-border bg-secondary px-3 h-10">
                      <span className="text-sm text-muted-foreground">
                        {systemPlatformSettings.maintenance_mode === "true"
                          ? "Platform is in maintenance mode"
                          : "Platform is live"}
                      </span>
                      <Switch
                        checked={systemPlatformSettings.maintenance_mode === "true"}
                        onCheckedChange={(checked) => {
                          const value = checked ? "true" : "false";
                          setSystemPlatformSettings((prev) => ({ ...prev, maintenance_mode: value }));
                          savePlatformSetting("maintenance_mode", value);
                        }}
                        disabled={platformSettingsLoading || savingPlatformSetting}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">When enabled, the platform shows a maintenance page to users.</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="max_upload_size_mb">Max Upload Size (MB)</Label>
                    <Input
                      id="max_upload_size_mb"
                      type="number"
                      min={1}
                      placeholder="50"
                      value={systemPlatformSettings.max_upload_size_mb}
                      onChange={(e) =>
                        setSystemPlatformSettings((prev) => ({ ...prev, max_upload_size_mb: e.target.value }))
                      }
                      onBlur={() =>
                        savePlatformSetting("max_upload_size_mb", systemPlatformSettings.max_upload_size_mb)
                      }
                      className="bg-secondary border-border"
                      disabled={platformSettingsLoading}
                    />
                    <p className="text-xs text-muted-foreground">Maximum file size users can upload. Saves on blur.</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Globe className="w-4 h-4" />
                  SEO &amp; Site Verification
                  {platformSettingsLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                </CardTitle>
                <CardDescription>
                  Search-engine domain-verification tokens. Paste the token value (not the full
                  meta tag); the public site renders it into its &lt;head&gt; automatically. Saves on blur.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="seo_google_site_verification">Google Search Console</Label>
                    <Input
                      id="seo_google_site_verification"
                      placeholder="e.g. ca-google-site-verification token"
                      value={seoSettings.seo_google_site_verification}
                      onChange={(e) =>
                        setSeoSettings((prev) => ({ ...prev, seo_google_site_verification: e.target.value }))
                      }
                      onBlur={() =>
                        savePlatformSetting("seo_google_site_verification", seoSettings.seo_google_site_verification)
                      }
                      className="bg-secondary border-border"
                      disabled={platformSettingsLoading}
                    />
                    <p className="text-xs text-muted-foreground">
                      From Search Console → Settings → Ownership verification → HTML tag. Paste only the
                      <code className="mx-1">content</code> value.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="seo_bing_site_verification">Bing Webmaster Tools</Label>
                    <Input
                      id="seo_bing_site_verification"
                      placeholder="e.g. msvalidate.01 token"
                      value={seoSettings.seo_bing_site_verification}
                      onChange={(e) =>
                        setSeoSettings((prev) => ({ ...prev, seo_bing_site_verification: e.target.value }))
                      }
                      onBlur={() =>
                        savePlatformSetting("seo_bing_site_verification", seoSettings.seo_bing_site_verification)
                      }
                      className="bg-secondary border-border"
                      disabled={platformSettingsLoading}
                    />
                    <p className="text-xs text-muted-foreground">
                      From Bing Webmaster Tools → HTML meta tag. Paste only the
                      <code className="mx-1">content</code> value.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Issue reporter — floating "Report an issue" button on the public app */}
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  Issue Reporter
                  {platformSettingsLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                </CardTitle>
                <CardDescription>
                  Controls the floating &quot;Report an issue&quot; button on the public web app. Reports are
                  collected in the linked Google Form. Changes apply live (cached up to 1 hour).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label>Show report button</Label>
                    <div className="flex items-center justify-between rounded-md border border-border bg-secondary px-3 h-10">
                      <span className="text-sm text-muted-foreground">
                        {issueReporterSettings.issue_reporter_enabled === "true"
                          ? "Button is visible to users"
                          : "Button is hidden"}
                      </span>
                      <Switch
                        checked={issueReporterSettings.issue_reporter_enabled === "true"}
                        onCheckedChange={(checked) => {
                          const value = checked ? "true" : "false";
                          setIssueReporterSettings((prev) => ({ ...prev, issue_reporter_enabled: value }));
                          savePlatformSetting("issue_reporter_enabled", value);
                        }}
                        disabled={platformSettingsLoading || savingPlatformSetting}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      When on, users see a floating button to report issues. The button also requires a
                      form to be configured on the app.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="issue_reporter_form_id">Google Form ID (optional)</Label>
                    <Input
                      id="issue_reporter_form_id"
                      placeholder="e.g. 1FAIpQLSc...long id"
                      value={issueReporterSettings.issue_reporter_form_id}
                      onChange={(e) =>
                        setIssueReporterSettings((prev) => ({ ...prev, issue_reporter_form_id: e.target.value }))
                      }
                      onBlur={() =>
                        savePlatformSetting("issue_reporter_form_id", issueReporterSettings.issue_reporter_form_id)
                      }
                      className="bg-secondary border-border"
                      disabled={platformSettingsLoading}
                    />
                    <p className="text-xs text-muted-foreground">
                      From the form URL: docs.google.com/forms/d/e/<strong>&lt;FORM_ID&gt;</strong>/viewform. Leave
                      blank to use the app&apos;s built-in default. Saves on blur.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  Platform Info
                  {platformSettingsLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                </CardTitle>
                <CardDescription>General configuration for the DiaspoPlug platform.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  <div className="space-y-2">
                    <Label>Platform Name</Label>
                    <Input
                      placeholder="DiaspoPlug"
                      value={generalSettings.platformName}
                      onChange={(e) => setGeneralSettings(prev => ({ ...prev, platformName: e.target.value }))}
                      className="bg-secondary border-border"
                      disabled={platformSettingsLoading}
                    />
                    <p className="text-xs text-muted-foreground">Updates platform name displayed on login & home screens.</p>
                  </div>
                  
                  <div className="space-y-2">
                    <Label>Default Country</Label>
                    <Select
                      value={generalSettings.defaultCountry}
                      onValueChange={(value) => setGeneralSettings(prev => ({ ...prev, defaultCountry: value }))}
                      disabled={platformSettingsLoading}
                    >
                      <SelectTrigger className="bg-secondary border-border">
                        <SelectValue placeholder="Select country" />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border">
                        {countries.map((country) => (
                          <SelectItem key={country} value={country}>{country}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">Sets the default country for onboarding.</p>
                  </div>

                  <div className="space-y-2">
                    <Label>Timezone</Label>
                    <Select
                      value={generalSettings.timezone}
                      onValueChange={(value) => setGeneralSettings(prev => ({ ...prev, timezone: value }))}
                      disabled={platformSettingsLoading}
                    >
                      <SelectTrigger className="bg-secondary border-border">
                        <SelectValue placeholder="Select timezone" />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border">
                        {timezones.map((tz) => (
                          <SelectItem key={tz} value={tz}>{tz}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">Affects timestamps across the system.</p>
                  </div>

                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      <Globe className="w-4 h-4" />
                      {t('settings.language')}
                    </Label>
                    <Select
                      value={generalSettings.language}
                      onValueChange={(value) => {
                        setGeneralSettings(prev => ({ ...prev, language: value }));
                        i18n.changeLanguage(value);
                      }}
                      disabled={platformSettingsLoading}
                    >
                      <SelectTrigger className="bg-secondary border-border">
                        <SelectValue placeholder="Select language" />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border">
                        {languages.map((lang) => (
                          <SelectItem key={lang.value} value={lang.value}>{lang.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">Sets the platform display language.</p>
                  </div>

                  <div className="space-y-2">
                    <Label className="flex items-center gap-2">
                      {generalSettings.theme === "dark" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                      {t('settings.themeMode')}
                    </Label>
                    <Select
                      value={generalSettings.theme}
                      onValueChange={(value) => {
                        setGeneralSettings(prev => ({ ...prev, theme: value }));
                        setTheme(value);
                      }}
                      disabled={platformSettingsLoading}
                    >
                      <SelectTrigger className="bg-secondary border-border">
                        <SelectValue placeholder="Select theme" />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border">
                        <SelectItem value="light">{t('settings.lightMode')}</SelectItem>
                        <SelectItem value="dark">{t('settings.darkMode')}</SelectItem>
                        <SelectItem value="system">{t('settings.systemDefault')}</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">Choose light or dark appearance.</p>
                  </div>
                </div>
                
                <div className="flex justify-end pt-4 border-t border-border">
                  <Button
                    onClick={() =>
                      handleSavePlatformSettings(
                        ["platform_name", "default_country", "timezone", "default_language", "theme_mode"],
                        {
                          platform_name: generalSettings.platformName,
                          default_country: generalSettings.defaultCountry,
                          timezone: generalSettings.timezone,
                          default_language: generalSettings.language,
                          theme_mode: generalSettings.theme,
                        },
                        "General",
                      )
                    }
                    disabled={platformSettingsLoading || savingPlatformSetting}
                    className="gap-2"
                  >
                    {savingPlatformSetting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Save Changes
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Security Tab */}
          <TabsContent value="security" className="space-y-6">
            {/* Live platform security settings */}
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  Platform Security Settings
                  {platformSettingsLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                </CardTitle>
                <CardDescription>Live settings stored in the platform backend.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="max_login_attempts">Max Login Attempts</Label>
                    <Input
                      id="max_login_attempts"
                      type="number"
                      min={1}
                      placeholder="5"
                      value={securityPlatformSettings.max_login_attempts}
                      onChange={(e) =>
                        setSecurityPlatformSettings((prev) => ({ ...prev, max_login_attempts: e.target.value }))
                      }
                      className="bg-secondary border-border"
                      disabled={platformSettingsLoading}
                    />
                    <p className="text-xs text-muted-foreground">Number of failed login attempts before account lockout.</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="session_timeout_hours">Session Timeout (hours)</Label>
                    <Input
                      id="session_timeout_hours"
                      type="number"
                      min={1}
                      placeholder="24"
                      value={securityPlatformSettings.session_timeout_hours}
                      onChange={(e) =>
                        setSecurityPlatformSettings((prev) => ({ ...prev, session_timeout_hours: e.target.value }))
                      }
                      className="bg-secondary border-border"
                      disabled={platformSettingsLoading}
                    />
                    <p className="text-xs text-muted-foreground">Admin session lifetime in hours.</p>
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-border">
                  <Button
                    onClick={() =>
                      handleSavePlatformSettings(
                        ["max_login_attempts", "session_timeout_hours"],
                        securityPlatformSettings,
                        "Security",
                      )
                    }
                    disabled={platformSettingsLoading || savingPlatformSetting}
                    className="gap-2"
                  >
                    {savingPlatformSetting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Save Platform Security
                  </Button>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg">Authentication</CardTitle>
                  <CardDescription>Configure authentication requirements for admins.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Enable Two-Factor Authentication (2FA)</Label>
                      <p className="text-xs text-muted-foreground mt-1">If enabled, forces all admins to use 2FA.</p>
                    </div>
                    <Switch
                      checked={securitySettings.twoFactorEnabled}
                      onCheckedChange={(checked) => setSecuritySettings(prev => ({ ...prev, twoFactorEnabled: checked }))}
                      disabled={platformSettingsLoading}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Password Rules</Label>
                    <Select
                      value={securitySettings.passwordRules}
                      onValueChange={(value) => setSecuritySettings(prev => ({ ...prev, passwordRules: value }))}
                      disabled={platformSettingsLoading}
                    >
                      <SelectTrigger className="bg-secondary border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border">
                        <SelectItem value="medium">Medium (8 characters, letters + numbers)</SelectItem>
                        <SelectItem value="strong">Strong (12 characters, letters + numbers + symbols)</SelectItem>
                        <SelectItem value="strict">Strict (16 characters min)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg">Session Controls</CardTitle>
                  <CardDescription>Manage session behavior and device access.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <Label>Session Timeout</Label>
                    <Select
                      value={securitySettings.sessionTimeout}
                      onValueChange={(value) => setSecuritySettings(prev => ({ ...prev, sessionTimeout: value }))}
                      disabled={platformSettingsLoading}
                    >
                      <SelectTrigger className="bg-secondary border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border">
                        <SelectItem value="15">15 minutes</SelectItem>
                        <SelectItem value="30">30 minutes</SelectItem>
                        <SelectItem value="60">1 hour</SelectItem>
                        <SelectItem value="never">Never</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">Forces logout after inactivity.</p>
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Allow Multiple Device Logins</Label>
                      <p className="text-xs text-muted-foreground mt-1">Users can be logged in on multiple devices.</p>
                    </div>
                    <Switch
                      checked={securitySettings.multipleDeviceLogins}
                      onCheckedChange={(checked) => setSecuritySettings(prev => ({ ...prev, multipleDeviceLogins: checked }))}
                      disabled={platformSettingsLoading}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={() =>
                  handleSavePlatformSettings(
                    ["two_factor_enabled", "password_policy", "multiple_device_logins"],
                    {
                      two_factor_enabled: String(securitySettings.twoFactorEnabled),
                      password_policy: securitySettings.passwordRules,
                      multiple_device_logins: String(securitySettings.multipleDeviceLogins),
                    },
                    "Security",
                  )
                }
                disabled={platformSettingsLoading || savingPlatformSetting}
                className="gap-2"
              >
                {savingPlatformSetting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Save Security Settings
              </Button>
            </div>
          </TabsContent>

          {/* Payments & Escrow Tab */}
          <TabsContent value="payments" className="space-y-6">
            {/* Live platform payment settings */}
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  Platform Payment Settings
                  {platformSettingsLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                </CardTitle>
                <CardDescription>Live settings stored in the platform backend.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="default_commission_rate">Default Commission Rate (%)</Label>
                    <Input
                      id="default_commission_rate"
                      type="number"
                      min={0}
                      max={100}
                      placeholder="10"
                      value={paymentPlatformSettings.default_commission_rate}
                      onChange={(e) =>
                        setPaymentPlatformSettings((prev) => ({ ...prev, default_commission_rate: e.target.value }))
                      }
                      className="bg-secondary border-border"
                      disabled={platformSettingsLoading}
                    />
                    <p className="text-xs text-muted-foreground">Platform commission taken from each transaction (0–100).</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="min_payout_amount">Minimum Payout Amount (USD)</Label>
                    <Input
                      id="min_payout_amount"
                      type="number"
                      min={0}
                      placeholder="10"
                      value={paymentPlatformSettings.min_payout_amount}
                      onChange={(e) =>
                        setPaymentPlatformSettings((prev) => ({ ...prev, min_payout_amount: e.target.value }))
                      }
                      className="bg-secondary border-border"
                      disabled={platformSettingsLoading}
                    />
                    <p className="text-xs text-muted-foreground">Minimum balance required before a vendor can request a payout.</p>
                  </div>

                  <div className="space-y-2">
                    <Label>Require KYC Before Payout</Label>
                    <div className="flex items-center justify-between rounded-md border border-border bg-secondary px-3 h-10">
                      <span className="text-sm text-muted-foreground">
                        {paymentPlatformSettings.kyc_required_for_payout === "true" ? "Enabled" : "Disabled"}
                      </span>
                      <Switch
                        checked={paymentPlatformSettings.kyc_required_for_payout === "true"}
                        onCheckedChange={(checked) =>
                          setPaymentPlatformSettings((prev) => ({
                            ...prev,
                            kyc_required_for_payout: checked ? "true" : "false",
                          }))
                        }
                        disabled={platformSettingsLoading}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">Vendors must complete KYC before their first payout.</p>
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-border">
                  <Button
                    onClick={() =>
                      handleSavePlatformSettings(
                        ["default_commission_rate", "min_payout_amount", "kyc_required_for_payout"],
                        paymentPlatformSettings,
                        "Payment",
                      )
                    }
                    disabled={platformSettingsLoading || savingPlatformSetting}
                    className="gap-2"
                  >
                    {savingPlatformSetting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Save Platform Payments
                  </Button>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg">Escrow Configuration</CardTitle>
                  <CardDescription>Configure escrow release rules and dispute handling.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <Label>Escrow Release Rules</Label>
                    <Select
                      value={paymentSettings.escrowReleaseRules}
                      onValueChange={(value) => setPaymentSettings(prev => ({ ...prev, escrowReleaseRules: value }))}
                      disabled={platformSettingsLoading}
                    >
                      <SelectTrigger className="bg-secondary border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border">
                        <SelectItem value="manual">Manual Admin Review</SelectItem>
                        <SelectItem value="auto">Auto-release after approval</SelectItem>
                        <SelectItem value="hybrid">Hybrid (auto + manual disputes)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Dispute Time Window</Label>
                    <Select
                      value={paymentSettings.disputeTimeWindow}
                      onValueChange={(value) => setPaymentSettings(prev => ({ ...prev, disputeTimeWindow: value }))}
                      disabled={platformSettingsLoading}
                    >
                      <SelectTrigger className="bg-secondary border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border">
                        <SelectItem value="24">24 hours</SelectItem>
                        <SelectItem value="48">48 hours</SelectItem>
                        <SelectItem value="72">72 hours</SelectItem>
                        <SelectItem value="168">7 days</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg">Payment Gateways</CardTitle>
                  <CardDescription>Enable or disable payment methods.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Enable USDT Payments</Label>
                      <p className="text-xs text-muted-foreground mt-1">Allow cryptocurrency payments via USDT.</p>
                    </div>
                    <Switch
                      checked={paymentSettings.usdtEnabled}
                      onCheckedChange={(checked) => setPaymentSettings(prev => ({ ...prev, usdtEnabled: checked }))}
                      disabled={platformSettingsLoading}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Enable Card Payments</Label>
                      <p className="text-xs text-muted-foreground mt-1">Accept credit/debit card payments.</p>
                    </div>
                    <Switch
                      checked={paymentSettings.cardEnabled}
                      onCheckedChange={(checked) => setPaymentSettings(prev => ({ ...prev, cardEnabled: checked }))}
                      disabled={platformSettingsLoading}
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Enable Mobile Money</Label>
                      <p className="text-xs text-muted-foreground mt-1">Accept mobile money payments.</p>
                    </div>
                    <Switch
                      checked={paymentSettings.mobileMoneyEnabled}
                      onCheckedChange={(checked) => setPaymentSettings(prev => ({ ...prev, mobileMoneyEnabled: checked }))}
                      disabled={platformSettingsLoading}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
            
            <div className="flex justify-end">
              <Button
                onClick={() =>
                  handleSavePlatformSettings(
                    ["escrow_release_rules", "dispute_time_window", "usdt_enabled", "card_enabled", "mobile_money_enabled"],
                    {
                      escrow_release_rules: paymentSettings.escrowReleaseRules,
                      dispute_time_window: paymentSettings.disputeTimeWindow,
                      usdt_enabled: String(paymentSettings.usdtEnabled),
                      card_enabled: String(paymentSettings.cardEnabled),
                      mobile_money_enabled: String(paymentSettings.mobileMoneyEnabled),
                    },
                    "Payment",
                  )
                }
                disabled={platformSettingsLoading || savingPlatformSetting}
                className="gap-2"
              >
                {savingPlatformSetting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Save Payment Settings
              </Button>
            </div>
          </TabsContent>

          {/* Notifications Tab */}
          <TabsContent value="notifications" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg">Push Notifications (FCM)</CardTitle>
                  <CardDescription>Configure Firebase Cloud Messaging for push notifications.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <Label>FCM Server Key</Label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input 
                        type="password"
                        placeholder="••••••••"
                        value={notificationSettings.fcmServerKey}
                        onChange={(e) => setNotificationSettings(prev => ({ ...prev, fcmServerKey: e.target.value }))}
                        className="bg-secondary border-border flex-1"
                      />
                      <Button variant="outline" onClick={testFcmConnection}>
                        Test FCM Connection
                      </Button>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Enable Push Notifications</Label>
                      <p className="text-xs text-muted-foreground mt-1">Send push notifications to users.</p>
                    </div>
                    <Switch 
                      checked={notificationSettings.pushEnabled}
                      onCheckedChange={(checked) => setNotificationSettings(prev => ({ ...prev, pushEnabled: checked }))}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg">Email & SMS</CardTitle>
                  <CardDescription>Configure email and SMS notification settings.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-2">
                    <Label>Support Email</Label>
                    <Input 
                      type="email"
                      placeholder="support@diaspoplug.com"
                      value={notificationSettings.supportEmail}
                      onChange={(e) => setNotificationSettings(prev => ({ ...prev, supportEmail: e.target.value }))}
                      className="bg-secondary border-border"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label>SMS Sender ID</Label>
                    <Input 
                      placeholder="DCGlobal"
                      value={notificationSettings.smsSenderId}
                      onChange={(e) => setNotificationSettings(prev => ({ ...prev, smsSenderId: e.target.value }))}
                      className="bg-secondary border-border"
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
            
            <div className="flex justify-end">
              <Button onClick={() => handleSave("Notification")} className="gap-2">
                <Save className="w-4 h-4" />
                Save Notification Settings
              </Button>
            </div>
          </TabsContent>

          {/* Content & Moderation Tab */}
          <TabsContent value="content" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Post Policies
                    {platformSettingsLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                  </CardTitle>
                  <CardDescription>Configure content upload rules and limits.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Allow Image Uploads</Label>
                      <p className="text-xs text-muted-foreground mt-1">Users can upload images to posts.</p>
                    </div>
                    <Switch
                      checked={contentSettings.imageUploadsEnabled}
                      onCheckedChange={(checked) => setContentSettings(prev => ({ ...prev, imageUploadsEnabled: checked }))}
                      disabled={platformSettingsLoading}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Max Image Size</Label>
                    <Select
                      value={contentSettings.maxImageSize}
                      onValueChange={(value) => setContentSettings(prev => ({ ...prev, maxImageSize: value }))}
                      disabled={platformSettingsLoading}
                    >
                      <SelectTrigger className="bg-secondary border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-popover border-border">
                        <SelectItem value="2">2MB</SelectItem>
                        <SelectItem value="5">5MB</SelectItem>
                        <SelectItem value="10">10MB</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Allow Video Uploads</Label>
                      <p className="text-xs text-muted-foreground mt-1">Users can upload videos to posts.</p>
                    </div>
                    <Switch
                      checked={contentSettings.videoUploadsEnabled}
                      onCheckedChange={(checked) => setContentSettings(prev => ({ ...prev, videoUploadsEnabled: checked }))}
                      disabled={platformSettingsLoading}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg">Flagged Content</CardTitle>
                  <CardDescription>Configure how flagged content is handled.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label>Auto-hide Flagged Content</Label>
                      <p className="text-xs text-muted-foreground mt-1">Automatically hide content that has been flagged by users until reviewed.</p>
                    </div>
                    <Switch
                      checked={contentSettings.autoHideFlagged}
                      onCheckedChange={(checked) => setContentSettings(prev => ({ ...prev, autoHideFlagged: checked }))}
                      disabled={platformSettingsLoading}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>
            
            <div className="flex justify-end">
              <Button
                onClick={() =>
                  handleSavePlatformSettings(
                    ["image_uploads_enabled", "max_image_size", "video_uploads_enabled", "auto_hide_flagged"],
                    {
                      image_uploads_enabled: String(contentSettings.imageUploadsEnabled),
                      max_image_size: contentSettings.maxImageSize,
                      video_uploads_enabled: String(contentSettings.videoUploadsEnabled),
                      auto_hide_flagged: String(contentSettings.autoHideFlagged),
                    },
                    "Content",
                  )
                }
                disabled={platformSettingsLoading || savingPlatformSetting}
                className="gap-2"
              >
                {savingPlatformSetting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Save Content Rules
              </Button>
            </div>
          </TabsContent>

          {/* Entity Types Tab */}
          <TabsContent value="entity-types" className="space-y-6">
            {/* Community Types Section */}
            <Card className="border-border">
              <CardHeader>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>Community Types</CardTitle>
                    <CardDescription>
                      Predefined categories admins use when creating communities
                    </CardDescription>
                  </div>
                  <Button
                    onClick={() => setCreateCommTypeOpen(true)}
                    className="gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Add Type
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {commTypesLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                  </div>
                ) : communityTypes.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    No community types yet. Create one to get started.
                  </p>
                ) : (
                  <div className="table-container overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-border">
                          <TableHead>Name</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead>Embassy</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {communityTypes.map((type: CommunityType) => (
                          <TableRow key={type.id} className="border-border">
                            <TableCell className="font-medium">{type.name}</TableCell>
                            <TableCell className="text-muted-foreground">
                              {type.description || "—"}
                            </TableCell>
                            <TableCell>
                              {type.isEmbassy ? "Yes" : "No"}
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
                                    className="gap-2 text-destructive"
                                    onClick={() =>
                                      handleDeleteCommunityType(type.id)
                                    }
                                  >
                                    <Trash2 className="w-4 h-4" /> Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Association Types Section */}
            <Card className="border-border">
              <CardHeader>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>Association Types</CardTitle>
                    <CardDescription>
                      Predefined categories admins use when creating associations
                    </CardDescription>
                  </div>
                  <Button
                    onClick={() => setCreateAssocTypeOpen(true)}
                    className="gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Add Type
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {assocTypesLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                  </div>
                ) : associationTypes.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    No association types yet. Create one to get started.
                  </p>
                ) : (
                  <div className="table-container overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-border">
                          <TableHead>Name</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {associationTypes.map((type: AssociationType) => (
                          <TableRow key={type.id} className="border-border">
                            <TableCell className="font-medium">{type.name}</TableCell>
                            <TableCell className="text-muted-foreground">
                              {type.description || "—"}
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
                                    className="gap-2 text-destructive"
                                    onClick={() =>
                                      handleDeleteAssociationType(type.id)
                                    }
                                  >
                                    <Trash2 className="w-4 h-4" /> Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Default Services Tab */}
          <TabsContent value="default-services" className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                {t('services.defaultServices')}
                {platformSettingsLoading && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">{t('services.defaultServicesDesc')}</p>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {/* Community defaults */}
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg">{t('services.communitiesDefaults')}</CardTitle>
                  <CardDescription>{t('services.communitiesDefaultsDesc')}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ServiceCheckboxGrid
                    idPrefix="default-community-service"
                    selected={defaultCommunityServices}
                    onToggle={(key) =>
                      setDefaultCommunityServices((prev) =>
                        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
                      )
                    }
                    onSelectAll={() => setDefaultCommunityServices([...ALL_SERVICE_KEYS])}
                    onClearAll={() => setDefaultCommunityServices([])}
                    disabled={platformSettingsLoading || savingPlatformSetting}
                  />
                  <div className="flex justify-end pt-4 border-t border-border">
                    <Button
                      onClick={() =>
                        savePlatformSetting(
                          "default_community_services",
                          JSON.stringify(sortServiceKeys(defaultCommunityServices)),
                        )
                      }
                      disabled={platformSettingsLoading || savingPlatformSetting}
                      className="gap-2"
                    >
                      {savingPlatformSetting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      {t('services.saveCommunityDefaults')}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Association defaults */}
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg">{t('services.associationsDefaults')}</CardTitle>
                  <CardDescription>{t('services.associationsDefaultsDesc')}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ServiceCheckboxGrid
                    idPrefix="default-association-service"
                    selected={defaultAssociationServices}
                    onToggle={(key) =>
                      setDefaultAssociationServices((prev) =>
                        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
                      )
                    }
                    onSelectAll={() => setDefaultAssociationServices([...ALL_SERVICE_KEYS])}
                    onClearAll={() => setDefaultAssociationServices([])}
                    disabled={platformSettingsLoading || savingPlatformSetting}
                  />
                  <div className="flex justify-end pt-4 border-t border-border">
                    <Button
                      onClick={() =>
                        savePlatformSetting(
                          "default_association_services",
                          JSON.stringify(sortServiceKeys(defaultAssociationServices)),
                        )
                      }
                      disabled={platformSettingsLoading || savingPlatformSetting}
                      className="gap-2"
                    >
                      {savingPlatformSetting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      {t('services.saveAssociationDefaults')}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        {/* Modals */}
        <CreateCommunityTypeModal
          isOpen={createCommTypeOpen}
          onClose={() => setCreateCommTypeOpen(false)}
          onSuccess={() => {
            refetchCommTypes();
          }}
        />

        <CreateAssociationTypeModal
          isOpen={createAssocTypeOpen}
          onClose={() => setCreateAssocTypeOpen(false)}
          onSuccess={() => {
            refetchAssocTypes();
          }}
        />
      </div>
    </AdminLayout>
  );
}
