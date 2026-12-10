import { useState, useEffect, useId, useCallback, useRef } from "react";
import { format, isSameDay } from "date-fns";
import { Event, EventFormData, EventType } from "@/types/events";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon, ChevronLeft, ChevronRight, Upload, Check, X, Plus, Trash2, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { EVENT_BANNER_MAX_BYTES } from "@/lib/eventBannerUpload";
import { useT } from "@/hooks/useT";
import { toast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
import { RegistrationSection } from "@/components/events/RegistrationFormBuilder";
import {
  BUILTIN_IDS,
  defaultFieldDrafts,
  fieldsToDrafts,
  formSignature,
  normalizeRegistrationLink,
  validateDrafts,
  type RegistrationFormField,
} from "@/lib/eventRegistrationForm";

/** Older list payloads carry no `builtin`; a reserved id still marks a default field. */
function withBuiltin(fields: RegistrationFormField[] | null | undefined): RegistrationFormField[] {
  return (fields ?? []).map((f) => ({ ...f, builtin: f.builtin ?? (BUILTIN_IDS.includes(f.id) ? f.id : null) }));
}

const createDefaultTicket = (currency = "USD") => ({
  name: "General Admission",
  ticketType: "general" as const,
  price: 0,
  currency,
  quantity: 120,
  maxPerOrder: 4,
  isActive: true,
});

const EMPTY_EVENT_FORM: EventFormData = {
  title: "",
  description: "",
  eventCategory: "OTHER",
  visibility: "public",
  bannerImage: null,
  date: undefined,
  endDate: undefined,
  startTime: "",
  endTime: "",
  eventType: "in-person",
  venue: "",
  address: "",
  city: "",
  country: "",
  virtualLink: "",
  registrationMode: "IN_APP",
  registrationLink: "",
  // A new event starts with the four default fields (rebuilt on every open, below).
  registrationFields: [],
  registrationBaseline: null,
  savedRegistrationMode: null,
  registeredCount: 0,
  isPaid: false,
  tickets: [createDefaultTicket("USD")],
  ticketType: "free",
  ticketName: "General Admission",
  ticketDescription: "",
  ticketPrice: 0,
  ticketQuantity: 120,
  ticketMaxPerOrder: 4,
  ticketIsActive: true,
  currency: "USD",
  hasParticipantLimit: false,
  maxParticipants: 100,
  publishNow: false,
  notifyMembers: true,
};

interface CreateEditEventModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** True when creating a new event (not editing). Used to reset form each time the create dialog opens. */
  isCreatingNew: boolean;
  event?: Event | null;
  onSubmit: (data: EventFormData) => void | Promise<void>;
}

export function CreateEditEventModal({
  open,
  onOpenChange,
  isCreatingNew,
  event,
  onSubmit,
}: CreateEditEventModalProps) {
  const t = useT("events");
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState<EventFormData>(EMPTY_EVENT_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      return;
    }

    const justOpened = !prevOpenRef.current;
    prevOpenRef.current = true;

    if (isCreatingNew && justOpened) {
      setFormData({ ...EMPTY_EVENT_FORM, registrationFields: defaultFieldDrafts() });
      setCurrentStep(1);
      return;
    }

    if (isCreatingNew) {
      return;
    }

    if (!event) {
      return;
    }

    const eventType: EventType =
      event.locationType === "PHYSICAL" ? "in-person" : event.locationType === "VIRTUAL" ? "virtual" : "hybrid";
    setFormData({
      ...EMPTY_EVENT_FORM,
      title: event.title,
      description: event.description,
      eventCategory: event.eventCategory ?? "OTHER",
      visibility: (event.visibility ?? "public").toLowerCase(),
      date: event.startAt ? new Date(event.startAt) : undefined,
      endDate: event.endAt ? new Date(event.endAt) : undefined,
      startTime: event.startAt ? format(new Date(event.startAt), "HH:mm") : "",
      endTime: event.endAt ? format(new Date(event.endAt), "HH:mm") : "",
      eventType,
      venue: event.locationDetails?.venueName ?? "",
      address: event.locationDetails?.address ?? "",
      city: event.locationDetails?.city ?? "",
      country: event.locationDetails?.country ?? "",
      virtualLink: event.locationDetails?.virtualLink || "",
      registrationMode: event.registrationMode === "EXTERNAL" ? "EXTERNAL" : "IN_APP",
      registrationLink: event.registrationLink ?? "",
      registrationFields: fieldsToDrafts(withBuiltin(event.registrationFormFields)),
      registrationBaseline: formSignature(fieldsToDrafts(withBuiltin(event.registrationFormFields))),
      savedRegistrationMode: event.registrationMode === "EXTERNAL" ? "EXTERNAL" : "IN_APP",
      registeredCount: event.registrationCount ?? 0,
      isPaid: event.isPaid,
      tickets:
        event.tickets && event.tickets.length > 0
          ? event.tickets.map((ticket) => ({
              name: ticket.name ?? "General Admission",
              ticketType:
                ticket.ticketType === "vip" ||
                ticket.ticketType === "early_bird" ||
                ticket.ticketType === "group" ||
                ticket.ticketType === "student" ||
                ticket.ticketType === "member" ||
                ticket.ticketType === "general" ||
                ticket.ticketType === "free"
                  ? ticket.ticketType
                  : ticket.priceInCents > 0
                    ? "general"
                    : "free",
              price: ticket.priceInCents > 0 ? ticket.priceInCents / 100 : 0,
              currency: event.currency || "USD",
              quantity: ticket.availableQuantity ?? 120,
              maxPerOrder: 4,
              isActive: true,
            }))
          : [createDefaultTicket(event.currency || "USD")],
      ticketType: event.isPaid ? "general" : "free",
      ticketName: event.tickets?.[0]?.name ?? "General Admission",
      ticketDescription: event.tickets?.[0]?.description ?? "",
      ticketPrice: event.tickets?.[0] ? event.tickets[0].priceInCents / 100 : 0,
      ticketQuantity: event.tickets?.[0]?.availableQuantity ?? 120,
      ticketMaxPerOrder: 4,
      ticketIsActive: true,
      currency: event.currency || "USD",
      hasParticipantLimit: event.capacity != null && event.capacity > 0,
      maxParticipants: event.capacity || 100,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isCreatingNew, event?.id, event?.description]);

  const { t: tr } = useTranslation();
  const [registrationShowErrors, setRegistrationShowErrors] = useState(false);

  const steps = [
    { id: 1, title: t.basicInformation },
    { id: 2, title: t.scheduleLocation },
    { id: 3, title: t.ticketingCapacity },
    { id: 4, title: tr("events.registration.title") },
    { id: 5, title: t.visibilitySettings },
  ];

  const updateField = <K extends keyof EventFormData>(field: K, value: EventFormData[K]) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const updateTicket = <K extends keyof EventFormData["tickets"][number]>(
    index: number,
    field: K,
    value: EventFormData["tickets"][number][K],
  ) => {
    setFormData((prev) => ({
      ...prev,
      tickets: prev.tickets.map((ticket, i) =>
        i === index ? { ...ticket, [field]: value } : ticket,
      ),
    }));
  };

  const addTicket = () => {
    setFormData((prev) => ({
      ...prev,
      tickets: [...prev.tickets, createDefaultTicket(prev.currency || "USD")],
      isPaid: true,
    }));
  };

  const removeTicket = (index: number) => {
    setFormData((prev) => {
      const nextTickets = prev.tickets.filter((_, i) => i !== index);
      return {
        ...prev,
        tickets: nextTickets.length > 0 ? nextTickets : [createDefaultTicket(prev.currency || "USD")],
      };
    });
  };

  const bannerInputId = useId();
  const [bannerDragActive, setBannerDragActive] = useState(false);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (formData.bannerImage) {
      const url = URL.createObjectURL(formData.bannerImage);
      setBannerPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setBannerPreviewUrl(event?.coverImageUrl ?? null);
  }, [formData.bannerImage, event?.coverImageUrl]);

  useEffect(() => {
    if (!open) setBannerDragActive(false);
  }, [open]);

  const applyBannerFile = useCallback((file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    if (file.size > EVENT_BANNER_MAX_BYTES) {
      toast({
        title: "File too large",
        description: "Banner image must be 2MB or smaller.",
        variant: "destructive",
      });
      return;
    }
    setFormData((prev) => ({ ...prev, bannerImage: file }));
  }, []);

  const handleBannerInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    applyBannerFile(e.target.files?.[0]);
    e.target.value = "";
  };

  const handleBannerDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setBannerDragActive(false);
    applyBannerFile(e.dataTransfer.files?.[0]);
  };

  const handleBannerDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setBannerDragActive(true);
  };

  const handleBannerDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setBannerDragActive(false);
    }
  };

  const clearBanner = () => {
    updateField("bannerImage", null);
  };

  const validateStep = (step: number): string | null => {
    if (step === 1) {
      if (!formData.title.trim()) return "Event title is required.";
      if (formData.title.trim().length < 5) {
        return "Event title must be at least 5 characters long.";
      }
      if (!formData.description.trim()) return "Event description is required.";
      if (formData.description.trim().length < 20) {
        return "Event description must be at least 20 characters long.";
      }
    }
    if (step === 2) {
      if (!formData.date) return "Event date is required.";
      if (!formData.startTime) return "Start time is required.";
      if (!formData.endTime) return "End time is required.";
      if (formData.endDate && formData.endDate < formData.date) {
        return "End date cannot be before the start date.";
      }
      // Time ordering only matters within a single day; multi-day events may end at
      // any time on a later date.
      const singleDay = !formData.endDate || isSameDay(formData.date, formData.endDate);
      if (singleDay && formData.endTime <= formData.startTime) {
        return "End time must be after start time.";
      }
      if (formData.eventType === "in-person" || formData.eventType === "hybrid") {
        if (!formData.venue.trim()) return "Venue name is required.";
        if (!formData.address.trim()) return "Street address is required.";
        if (!formData.city.trim()) return "City is required.";
        if (!formData.country.trim()) return "Country is required.";
      }
    }
    if (step === 3 && formData.isPaid) {
      if (!Array.isArray(formData.tickets) || formData.tickets.length === 0) {
        return "Add at least one ticket for paid events.";
      }
      const hasBillableTicket = formData.tickets.some(
        (ticket) => ticket.ticketType !== "free" && Number(ticket.price) > 0,
      );
      if (!hasBillableTicket) {
        return "At least one non-free ticket must have a price greater than 0.";
      }
      for (let i = 0; i < formData.tickets.length; i += 1) {
        const ticket = formData.tickets[i];
        if (!ticket.name.trim()) {
          return `Ticket #${i + 1} name is required.`;
        }
        if (ticket.ticketType !== "free" && (!Number.isFinite(ticket.price) || ticket.price <= 0)) {
          return `Ticket #${i + 1} price must be greater than 0.`;
        }
        if (!Number.isFinite(ticket.quantity) || ticket.quantity < 1) {
          return `Ticket #${i + 1} quantity must be at least 1.`;
        }
        if (!Number.isFinite(ticket.maxPerOrder) || ticket.maxPerOrder < 1) {
          return `Ticket #${i + 1} max per order must be at least 1.`;
        }
        if (ticket.maxPerOrder > ticket.quantity) {
          return `Ticket #${i + 1} max per order cannot exceed quantity.`;
        }
      }
    }
    if (step === 4) {
      if (formData.registrationMode === "EXTERNAL") {
        if (!normalizeRegistrationLink(formData.registrationLink)) return tr("events.registration.urlInvalid");
      } else if (!validateDrafts(formData.registrationFields).ok) {
        return tr("events.registration.err_form");
      }
    }
    if (step === 3 && formData.hasParticipantLimit) {
      if (!Number.isFinite(formData.maxParticipants) || formData.maxParticipants <= 0) {
        return "Maximum participants must be greater than 0.";
      }
    }
    return null;
  };

  const handleNext = () => {
    const error = validateStep(currentStep);
    if (error) {
      if (currentStep === 4) setRegistrationShowErrors(true);
      toast({ title: "Required fields missing", description: error, variant: "destructive" });
      return;
    }
    if (currentStep < steps.length) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onSubmit(formData);
      onOpenChange(false);
      setCurrentStep(1);
    } catch {
      /* Parent shows toast; keep modal open */
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    onOpenChange(false);
    setCurrentStep(1);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isSubmitting && !nextOpen) {
          return;
        }
        if (!nextOpen) {
          setCurrentStep(1);
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-w-6xl w-[96vw] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {event ? t.editEventLabel : t.createEvent}
          </DialogTitle>
        </DialogHeader>

        {/* Step Indicator */}
        <div className="flex items-center justify-between gap-1 sm:gap-3 mb-6">
          {steps.map((step, index) => (
            <div key={step.id} className="flex items-center">
              <div className="flex flex-col items-center">
                <div
                  className={cn(
                    "w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors",
                    currentStep > step.id
                      ? "bg-primary text-primary-foreground"
                      : currentStep === step.id
                      ? "bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {currentStep > step.id ? <Check className="h-4 w-4" /> : step.id}
                </div>
                <span className="text-xs mt-1 text-muted-foreground hidden sm:block">
                  {step.title}
                </span>
              </div>
              {index < steps.length - 1 && (
                <div
                  className={cn(
                    "w-4 sm:w-20 h-0.5 mx-0.5 sm:mx-2",
                    currentStep > step.id ? "bg-primary" : "bg-muted"
                  )}
                />
              )}
            </div>
          ))}
        </div>

        {/* Step Content */}
        <div className="space-y-4 min-h-[300px]">
          {currentStep === 1 && (
            <>
              <div className="space-y-2">
                <Label htmlFor="title">{t.eventTitle} *</Label>
                <Input
                  id="title"
                  placeholder={t.enterEventTitle}
                  value={formData.title}
                  onChange={(e) => updateField("title", e.target.value)}
                />
                <p
                  className={`text-xs ${
                    formData.title.trim().length > 0 && formData.title.trim().length < 5
                      ? "text-destructive"
                      : "text-muted-foreground"
                  }`}
                >
                  Minimum 5 characters ({formData.title.trim().length}/5)
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">{t.eventDescription} *</Label>
                <Textarea
                  id="description"
                  placeholder={t.enterEventDescription}
                  rows={5}
                  value={formData.description}
                  onChange={(e) => updateField("description", e.target.value)}
                />
                <p
                  className={`text-xs ${
                    formData.description.trim().length > 0 && formData.description.trim().length < 20
                      ? "text-destructive"
                      : "text-muted-foreground"
                  }`}
                >
                  Minimum 20 characters ({formData.description.trim().length}/20)
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label>Category</Label>
                  <Select
                    value={formData.eventCategory ?? "OTHER"}
                    onValueChange={(value) => updateField("eventCategory", value)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="OTHER">Other</SelectItem>
                      <SelectItem value="BUSINESS">Business</SelectItem>
                      <SelectItem value="EDUCATION">Education</SelectItem>
                      <SelectItem value="COMMUNITY">Community</SelectItem>
                      <SelectItem value="ENTERTAINMENT">Entertainment</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Visibility</Label>
                  <Select
                    value={formData.visibility ?? "public"}
                    onValueChange={(value) => updateField("visibility", value)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="public">Public</SelectItem>
                      <SelectItem value="community">Community</SelectItem>
                      <SelectItem value="association">Association</SelectItem>
                      <SelectItem value="invite_only">Invite only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor={bannerInputId}>{t.bannerImageLabel}</Label>
                <div
                  role="group"
                  aria-label={t.bannerImageLabel}
                  onDragEnter={handleBannerDragOver}
                  onDragOver={handleBannerDragOver}
                  onDragLeave={handleBannerDragLeave}
                  onDrop={handleBannerDrop}
                  className={cn(
                    "border-2 border-dashed rounded-lg p-6 text-center transition-colors",
                    bannerDragActive
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/50",
                    formData.bannerImage && "border-primary/40"
                  )}
                >
                  <input
                    id={bannerInputId}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    className="hidden"
                    onChange={handleBannerInputChange}
                  />
                  <label
                    htmlFor={bannerInputId}
                    className="cursor-pointer flex flex-col items-center gap-2"
                  >
                    <Upload className="h-8 w-8 text-muted-foreground shrink-0" />
                    <p className="text-sm text-muted-foreground">{t.clickToUpload}</p>
                    <p className="text-xs text-muted-foreground">{t.imageFormat}</p>
                  </label>
                  {formData.bannerImage && (
                    <div className="mt-4 flex flex-col items-center gap-3">
                      {bannerPreviewUrl && (
                        <img
                          src={bannerPreviewUrl}
                          alt=""
                          className="max-h-32 w-full max-w-md rounded-md object-cover border border-border"
                        />
                      )}
                      <div className="flex items-center justify-center gap-2 flex-wrap">
                        <Badge variant="secondary">{formData.bannerImage.name}</Badge>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={(e) => {
                            e.preventDefault();
                            clearBanner();
                          }}
                          aria-label="Remove banner image"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {currentStep === 2 && (
            <>
              <div className="space-y-2">
                <Label>{t.eventDate} *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "w-full justify-start text-left font-normal",
                        !formData.date && "text-muted-foreground"
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {formData.date
                        ? formData.endDate && !isSameDay(formData.date, formData.endDate)
                          ? `${format(formData.date, "PPP")} – ${format(formData.endDate, "PPP")}`
                          : format(formData.date, "PPP")
                        : t.pickDate}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="range"
                      selected={{ from: formData.date, to: formData.endDate }}
                      onSelect={(range) => {
                        updateField("date", range?.from);
                        updateField("endDate", range?.to);
                      }}
                      numberOfMonths={2}
                      initialFocus
                      className="pointer-events-auto"
                      fromDate={isCreatingNew ? new Date() : undefined}
                    />
                  </PopoverContent>
                </Popover>
                <p className="text-xs text-muted-foreground">
                  Select a single day, or pick a start and end date for a multi-day event.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="startTime">{t.startTime} *</Label>
                  <Input
                    id="startTime"
                    type="time"
                    value={formData.startTime}
                    onChange={(e) => updateField("startTime", e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="endTime">{t.endTime} *</Label>
                  <Input
                    id="endTime"
                    type="time"
                    value={formData.endTime}
                    onChange={(e) => updateField("endTime", e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t.eventTypeLabel} *</Label>
                <Select
                  value={formData.eventType}
                  onValueChange={(value: EventType) => updateField("eventType", value)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="in-person">{t.inPerson}</SelectItem>
                    <SelectItem value="virtual">{t.virtual}</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {(formData.eventType === "in-person" || formData.eventType === "hybrid") && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="venue">{t.venueName} *</Label>
                    <Input
                      id="venue"
                      placeholder={t.venuePlaceholder}
                      value={formData.venue}
                      onChange={(e) => updateField("venue", e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="address">{t.streetAddress} *</Label>
                    <Input
                      id="address"
                      placeholder={t.addressPlaceholder}
                      value={formData.address}
                      onChange={(e) => updateField("address", e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="city">{t.city} *</Label>
                      <Input
                        id="city"
                        placeholder={t.cityPlaceholder}
                        value={formData.city}
                        onChange={(e) => updateField("city", e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="country">{t.country} *</Label>
                      <Input
                        id="country"
                        placeholder={t.countryPlaceholder}
                        value={formData.country}
                        onChange={(e) => updateField("country", e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              )}
              {(formData.eventType === "virtual" || formData.eventType === "hybrid") && (
                <div className="space-y-2">
                  <Label htmlFor="virtualLink">{t.virtualLinkLabel}</Label>
                  <Input
                    id="virtualLink"
                    type="url"
                    placeholder={t.addVirtualLink}
                    value={formData.virtualLink}
                    onChange={(e) => updateField("virtualLink", e.target.value)}
                  />
                </div>
              )}
            </>
          )}

          {currentStep === 3 && (
            <>
              <div className="flex items-center justify-between gap-3 p-4 rounded-lg border border-border">
                <div>
                  <Label>{t.isPaidEvent}</Label>
                  <p className="text-sm text-muted-foreground">
                    {t.enableTicketPrice}
                  </p>
                </div>
                <Switch
                  checked={formData.isPaid}
                  onCheckedChange={(checked) => {
                    if (!checked) {
                      setFormData((prev) => ({
                        ...prev,
                        isPaid: false,
                        ticketType: "free",
                        ticketPrice: 0,
                        tickets: prev.tickets.map((ticket) => ({
                          ...ticket,
                          ticketType: "free",
                          price: 0,
                        })),
                      }));
                      return;
                    }
                    updateField("isPaid", true);
                    updateField("ticketType", "general");
                  }}
                />
              </div>
              {formData.isPaid && (
                <div className="rounded-lg border border-border p-4 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">Ticket setup</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Add multiple ticket tiers (e.g. Early Bird, VIP, General Admission).
                      </p>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={addTicket}>
                      <Plus className="h-4 w-4 mr-1" />
                      Add ticket
                    </Button>
                  </div>

                  {formData.tickets.map((ticket, index) => (
                    <div key={`ticket-${index}`} className="rounded-md border border-border p-3">
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                        <div className="md:col-span-2 space-y-1">
                          <Label htmlFor={`ticketName-${index}`}>Name</Label>
                          <Input
                            id={`ticketName-${index}`}
                            placeholder="General Admission"
                            value={ticket.name}
                            onChange={(e) => updateTicket(index, "name", e.target.value)}
                          />
                        </div>
                        <div className="md:col-span-1 space-y-1">
                          <Label>Type</Label>
                          <Select
                            value={ticket.ticketType}
                            onValueChange={(value: "general" | "vip" | "early_bird" | "group" | "student" | "member" | "free") => {
                              updateTicket(index, "ticketType", value);
                              if (value === "free") {
                                updateTicket(index, "price", 0);
                              }
                            }}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="general">General</SelectItem>
                              <SelectItem value="vip">VIP</SelectItem>
                              <SelectItem value="early_bird">Early Bird</SelectItem>
                              <SelectItem value="group">Group</SelectItem>
                              <SelectItem value="student">Student</SelectItem>
                              <SelectItem value="member">Member</SelectItem>
                              <SelectItem value="free">Free</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="md:col-span-1 space-y-1">
                          <Label>{t.currency}</Label>
                          <Select
                            value={ticket.currency}
                            onValueChange={(value) => updateTicket(index, "currency", value)}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="USD">USD</SelectItem>
                              <SelectItem value="EUR">EUR</SelectItem>
                              <SelectItem value="GBP">GBP</SelectItem>
                              <SelectItem value="GHS">GHS</SelectItem>
                              <SelectItem value="NGN">NGN</SelectItem>
                              <SelectItem value="KES">KES</SelectItem>
                              <SelectItem value="ZAR">ZAR</SelectItem>
                              <SelectItem value="CAD">CAD</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="md:col-span-2 space-y-1">
                          <Label>Price</Label>
                          <Input
                            id={`ticketPrice-${index}`}
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="0"
                            value={ticket.price || ""}
                            disabled={ticket.ticketType === "free"}
                            onChange={(e) => updateTicket(index, "price", parseFloat(e.target.value) || 0)}
                          />
                        </div>
                        <div className="md:col-span-2 space-y-1">
                          <Label>Qty</Label>
                          <Input
                            id={`ticketQuantity-${index}`}
                            type="number"
                            min="1"
                            step="1"
                            placeholder="120"
                            value={ticket.quantity || ""}
                            onChange={(e) => updateTicket(index, "quantity", parseInt(e.target.value, 10) || 0)}
                          />
                        </div>
                        <div className="md:col-span-2 space-y-1">
                          <Label>Max</Label>
                          <Input
                            id={`ticketMaxPerOrder-${index}`}
                            type="number"
                            min="1"
                            step="1"
                            placeholder="4"
                            value={ticket.maxPerOrder || ""}
                            onChange={(e) => updateTicket(index, "maxPerOrder", parseInt(e.target.value, 10) || 0)}
                          />
                        </div>
                        <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-3">
                          <div className="flex items-center gap-2">
                            <Label>Active</Label>
                            <Switch
                              checked={ticket.isActive}
                              onCheckedChange={(checked) => updateTicket(index, "isActive", checked)}
                            />
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeTicket(index)}
                            disabled={formData.tickets.length === 1}
                            aria-label={`Remove ticket ${index + 1}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}

                </div>
              )}
              <div className="flex items-center justify-between gap-3 p-4 rounded-lg border border-border">
                <div>
                  <Label>{t.limitParticipants}</Label>
                  <p className="text-sm text-muted-foreground">
                    {t.setMaxAttendees}
                  </p>
                </div>
                <Switch
                  checked={formData.hasParticipantLimit}
                  onCheckedChange={(checked) => updateField("hasParticipantLimit", checked)}
                />
              </div>
              {formData.hasParticipantLimit && (
                <div className="space-y-2">
                  <Label htmlFor="maxParticipants">{t.maxParticipants}</Label>
                  <Input
                    id="maxParticipants"
                    type="number"
                    min="1"
                    placeholder="E.g., 200"
                    value={formData.maxParticipants || ""}
                    onChange={(e) => updateField("maxParticipants", parseInt(e.target.value) || 0)}
                  />
                </div>
              )}
            </>
          )}

          {currentStep === 4 && (
            <RegistrationSection
              mode={event ? "edit" : "create"}
              form={formData}
              onChange={(patch) => setFormData((prev) => ({ ...prev, ...patch }))}
              showErrors={registrationShowErrors}
            />
          )}

          {currentStep === 5 && (
            <>
              <div className="flex items-center justify-between gap-3 p-4 rounded-lg border border-border">
                <div>
                  <Label>{t.publishEventNow}</Label>
                  <p className="text-sm text-muted-foreground">
                    {t.makeEventVisible}
                  </p>
                </div>
                <Switch
                  checked={formData.publishNow}
                  onCheckedChange={(checked) => updateField("publishNow", checked)}
                />
              </div>
              <div className="flex items-center justify-between gap-3 p-4 rounded-lg border border-border">
                <div>
                  <Label>{t.sendNotification}</Label>
                  <p className="text-sm text-muted-foreground">
                    {t.notifyAllMembers}
                  </p>
                </div>
                <Switch
                  checked={formData.notifyMembers}
                  onCheckedChange={(checked) => updateField("notifyMembers", checked)}
                />
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 pt-4 border-t border-border">
          <Button
            variant="outline"
            onClick={handleBack}
            disabled={currentStep === 1 || isSubmitting}
          >
            <ChevronLeft className="h-4 w-4 mr-1" />
            {t.back}
          </Button>
          <div className="flex flex-wrap lg:flex-nowrap gap-2">
            <Button variant="outline" onClick={handleClose} disabled={isSubmitting}>
              {t.cancel}
            </Button>
            {currentStep < steps.length ? (
              <Button onClick={handleNext} disabled={isSubmitting}>
                {t.next}
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <Button onClick={handleSubmit} disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    {event ? "Saving changes..." : "Creating event..."}
                  </>
                ) : event ? (
                  t.saveChanges
                ) : (
                  t.createEvent
                )}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
