import { useTranslation } from "react-i18next";
import { BadgeCheck } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useAdminAuth } from "@/hooks/auth/useAdminAuth";
import { useSetOrganisationVerified } from "@/hooks/admin/useOrgApplications";
import { orgApplicationErrorMessage, type OrgKind } from "@/lib/orgApplications";

interface VerifiedToggleProps {
  kind: OrgKind;
  id: string;
  isVerified: boolean;
  /** Re-reads the organisation after the server confirmed the change. */
  onChanged: () => unknown;
}

/** System admins grant or remove the Verified badge. Shown nowhere else. */
export function VerifiedToggle({ kind, id, isVerified, onChanged }: VerifiedToggleProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { hasPlatformRole } = useAdminAuth(); // setOrganisationVerified is SYSTEM_ADMIN / SUPER_ADMIN only
  const [setVerified, { loading }] = useSetOrganisationVerified();
  if (!hasPlatformRole) return null;

  const change = async (verified: boolean) => {
    try {
      // errorPolicy "all": a refusal resolves with error(s) — check before any success toast.
      const result = (await setVerified({ variables: { kind, id, verified } })) as unknown as {
        data?: { setOrganisationVerified?: boolean } | null;
        error?: unknown;
        errors?: ReadonlyArray<unknown>;
      };
      if (result.error) throw result.error;
      if (result.errors?.length) throw { errors: result.errors };
      if (result.data?.setOrganisationVerified !== true) throw new Error("not confirmed");
      toast({ title: t(verified ? "orgApplications.verified.granted" : "orgApplications.verified.removed") });
      await Promise.resolve(onChanged());
    } catch (error) {
      toast({
        title: t("orgApplications.verified.failed"),
        description: orgApplicationErrorMessage(error, t),
        variant: "destructive",
      });
    }
  };

  return (
    <div className="flex items-center gap-2 rounded-md border border-border px-3 py-2">
      <BadgeCheck className="h-4 w-4 text-info" aria-hidden="true" />
      <Label htmlFor={`verified-${kind}`} className="cursor-pointer">
        {t("orgApplications.verified.label")}
      </Label>
      <Switch id={`verified-${kind}`} checked={isVerified} disabled={loading} onCheckedChange={(v) => void change(v)} />
    </div>
  );
}
