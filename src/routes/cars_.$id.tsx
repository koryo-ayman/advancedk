import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { PageLayout } from "@/components/site/PageLayout";
import { CarDamageDiagram } from "@/components/site/CarDamageDiagram";
import { useI18n, fmt } from "@/lib/i18n";
import { getVehicleBySlug } from "@/lib/catalog.functions";
import { createReservation } from "@/lib/payments.functions";
import { supabase } from "@/integrations/supabase/client";
import { WA_NUMBER, waLink } from "@/lib/whatsapp";
import {
  Calendar, Gauge, Fuel, Settings2, Palette, Zap, Circle, Car as CarIcon,
  Navigation, Shield, Hash, Fingerprint, Check, MessageCircle,
  ChevronLeft, ChevronRight, BadgeCheck, Search,
  CheckCircle2, AlertTriangle, XCircle,
} from "lucide-react";

export const Route = createFileRoute("/cars_/$id")({
  head: () => ({ meta: [{ title: "Vehicle · Advanced Koryo" }] }),
  component: CarDetail,
});

function CarDetail() {
  const params = Route.useParams();
  const { lang } = useI18n();
  const navigate = useNavigate();
  const fetcher = useServerFn(getVehicleBySlug);
  const reserve = useServerFn(createReservation);

  const { data: v, isLoading } = useQuery({
    queryKey: ["vehicle", params.id],
    queryFn: () => fetcher({ data: { slug: params.id } }),
  });

  const [active, setActive] = useState(0);
  const [reserving, setReserving] = useState(false);

  // Live KRW → SAR / USD exchange rate (falls back silently to stored prices on failure).
  const [exchangeRate, setExchangeRate] = useState<{ sar: number; usd: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("https://open.er-api.com/v6/latest/KRW")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d?.rates?.SAR) setExchangeRate({ sar: d.rates.SAR, usd: d.rates.USD ?? 0 });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (isLoading) return <DetailSkeleton />;

  if (!v) {
    return (
      <PageLayout>
        <div className="mx-auto max-w-md px-4 py-24 text-center">
          <div className="rounded-2xl border border-border bg-card p-8">
            <CarIcon className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <h1 className="text-xl font-bold">{lang === "ar" ? "السيارة غير موجودة" : "Vehicle not found"}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {lang === "ar" ? "قد لا تكون هذه السيارة متاحة بعد الآن." : "This vehicle may no longer be available."}
            </p>
            <Link to="/cars" className="mt-5 inline-flex items-center justify-center h-11 px-5 rounded-xl bg-gold text-gold-foreground font-bold text-sm">
              {lang === "ar" ? "العودة إلى السيارات" : "Back to inventory"}
            </Link>
          </div>
        </div>
      </PageLayout>
    );
  }

  const veh = v as any;
  const images: string[] = Array.isArray(veh.images) ? veh.images.filter(Boolean) : [];
  const activeImg = images[active] ?? images[0];
  const title = lang === "ar"
    ? (veh.title_ar || `${veh.make} ${veh.model} ${veh.year}`)
    : (veh.title_en || `${veh.year} ${veh.make} ${veh.model}`);

  const priceSAR = veh.price_sar != null ? Number(veh.price_sar) : null;
  const priceKRW = veh.price_krw != null ? Number(veh.price_krw) : null;
  const priceUSD = veh.price_usd != null ? Number(veh.price_usd) : null;
  const livePriceSar = exchangeRate && priceKRW ? Math.round(priceKRW * exchangeRate.sar) : priceSAR;
  const livePriceUsd = exchangeRate && priceKRW ? Math.round(priceKRW * exchangeRate.usd) : priceUSD;
  const depositSAR = Number(veh.deposit_sar ?? Math.max(500, Math.round((priceSAR ?? 0) * 0.05)));

  const fullUrl = typeof window !== "undefined" ? window.location.href : "";
  const stock = veh.stock_number ?? veh.id;
  const inquireMsg = lang === "ar"
    ? `مرحباً، أنا مهتم بالسيارة ${title} (المخزون: ${stock}). أرجو إرسال مزيد من التفاصيل.\n${fullUrl}`
    : `Hi, I'm interested in the ${veh.title_en || title} (Stock: ${stock}). Please send more details.\n${fullUrl}`;
  const inspectMsg = lang === "ar"
    ? `مرحباً، أرغب بطلب فحص للسيارة ${title} (المخزون: ${stock}).\n${fullUrl}`
    : `Hi, I'd like to request an inspection for the ${veh.title_en || title} (Stock: ${stock}).\n${fullUrl}`;

  const next = () => images.length && setActive((i) => (i + 1) % images.length);
  const prev = () => images.length && setActive((i) => (i - 1 + images.length) % images.length);

  async function reserveNow() {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return navigate({ to: "/auth" });
    setReserving(true);
    try {
      await reserve({
        data: {
          vehicleSlug: veh.slug || veh.id,
          vehicleSnapshot: {
            make: veh.make, model: veh.model, year: veh.year,
            fuel: (veh.fuel as any) === "petrol" ? "gasoline" : (veh.fuel as any) || "gasoline",
            priceSAR: priceSAR ?? 0, priceKRW: priceKRW ?? 0, image: activeImg ?? "",
          },
          depositAmount: depositSAR,
          currency: "SAR",
        },
      });
      navigate({ to: "/account" });
    } finally { setReserving(false); }
  }

  const STATUS: Record<string, { ar: string; en: string; cls: string }> = {
    available:    { ar: "متوفرة الآن", en: "Available Now", cls: "bg-green-500/15 text-green-700 dark:text-green-400" },
    reserved:     { ar: "محجوزة",      en: "Reserved",      cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
    sold:         { ar: "مباعة",       en: "Sold",          cls: "bg-destructive/15 text-destructive" },
    under_review: { ar: "تحت المراجعة", en: "Under review",  cls: "bg-blue-500/15 text-blue-700" },
    coming_soon:  { ar: "قريباً",       en: "Coming soon",   cls: "bg-purple-500/15 text-purple-700" },
  };
  const st = STATUS[veh.status] ?? { ar: veh.status, en: veh.status, cls: "bg-surface-elevated text-muted-foreground" };
  const canReserve = (priceSAR ?? 0) > 0 && veh.status === "available";

  const mileageLabel = veh.mileage_km == null
    ? "—"
    : Number(veh.mileage_km) === 0
      ? (lang === "ar" ? "غير محدد" : "Unspecified")
      : `${fmt(Number(veh.mileage_km))} km`;

  // Full specs (skip null)
  const specs: { icon: any; label: string; value: string }[] = [
    { icon: Calendar, label: lang === "ar" ? "السنة" : "Year", value: String(veh.year ?? "—") },
    { icon: Gauge, label: lang === "ar" ? "المسافة" : "Mileage", value: mileageLabel },
    { icon: Fuel, label: lang === "ar" ? "الوقود" : "Fuel type", value: veh.fuel ?? "—" },
    { icon: Settings2, label: lang === "ar" ? "ناقل الحركة" : "Transmission", value: veh.transmission ?? "—" },
    { icon: Palette, label: lang === "ar" ? "اللون الخارجي" : "Exterior color", value: veh.exterior_color ?? veh.color ?? "—" },
    ...(veh.interior_color ? [{ icon: Palette, label: lang === "ar" ? "اللون الداخلي" : "Interior color", value: veh.interior_color }] : []),
    ...(veh.engine_cc ? [{ icon: Zap, label: lang === "ar" ? "المحرك" : "Engine", value: `${fmt(Number(veh.engine_cc))} cc` }] : []),
    ...(veh.cylinders ? [{ icon: Circle, label: lang === "ar" ? "الأسطوانات" : "Cylinders", value: String(veh.cylinders) }] : []),
    { icon: CarIcon, label: lang === "ar" ? "نوع الهيكل" : "Body type", value: veh.body_type ?? "—" },
    ...(veh.drive_type ? [{ icon: Navigation, label: lang === "ar" ? "نوع الدفع" : "Drive type", value: veh.drive_type }] : []),
    { icon: Shield, label: lang === "ar" ? "الحالة" : "Condition", value: veh.condition ?? "—" },
    { icon: Hash, label: lang === "ar" ? "رقم المخزون" : "Stock No.", value: String(stock) },
    ...(veh.vin ? [{ icon: Fingerprint, label: "VIN", value: veh.vin }] : []),
  ];

  const description = lang === "ar" ? veh.description_ar : veh.description;
  const options: string[] = Array.isArray(veh.options) ? veh.options.filter(Boolean) : [];

  // Accident/inspection status → bilingual banner (mapper stores an English string).
  const accidentStr = String(veh.accident_history ?? "");
  const hasAccident = /accident recorded/i.test(accidentStr);
  const hasMinor = /minor|repair/i.test(accidentStr);
  const historyTone = accidentStr
    ? hasAccident
      ? { cls: "bg-destructive/10 border-destructive/30 text-destructive", Icon: XCircle, ar: "يوجد حادث مسجّل", en: "Accident recorded" }
      : hasMinor
        ? { cls: "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400", Icon: AlertTriangle, ar: "إصلاحات طفيفة فقط — بدون حادث هيكلي", en: "Minor repairs only — no structural accident" }
        : { cls: "bg-green-500/10 border-green-500/30 text-green-700 dark:text-green-400", Icon: CheckCircle2, ar: "لا يوجد تاريخ حوادث", en: "No accident history" }
    : null;
  const hasInspectionData = !!(veh.inspection_info || veh.engine_diagnostics || (veh.body_damage?.length ?? 0) > 0);

  const SectionTitle = ({ children }: { children: React.ReactNode }) => (
    <h2 className="text-lg font-semibold mb-4">{children}</h2>
  );

  return (
    <PageLayout waMessage={inquireMsg}>
      <div className="overflow-x-hidden">
        <div className="mx-auto max-w-7xl px-4 md:px-6 lg:px-8 pt-5 lg:pt-8 pb-24 lg:pb-16">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-1.5 text-xs text-muted-foreground mb-4 flex-wrap">
            <Link to="/" className="hover:text-foreground">{lang === "ar" ? "الرئيسية" : "Home"}</Link>
            <ChevronLeft className="w-3 h-3 rtl:rotate-180" />
            <Link to="/cars" className="hover:text-foreground">{lang === "ar" ? "السيارات" : "Cars"}</Link>
            <ChevronLeft className="w-3 h-3 rtl:rotate-180" />
            <span className="text-foreground font-medium truncate max-w-[12rem]">{title}</span>
          </nav>

          {/* Interleaved grid: gallery (col1/row1), panel (col2 sticky), details (col1/row2) */}
          <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6 lg:gap-10 items-start">

            {/* ===== GALLERY (mobile order 1, desktop col1 row1) ===== */}
            <section className="order-1 lg:col-start-1 lg:row-start-1 min-w-0">
              <div className="relative rounded-lg overflow-hidden bg-surface-elevated aspect-[4/3]">
                {activeImg ? (
                  <img src={activeImg} alt={title} className="absolute inset-0 w-full h-full object-cover" />
                ) : (
                  <div className="absolute inset-0 grid place-items-center text-muted-foreground"><CarIcon className="w-16 h-16" /></div>
                )}
                {images.length > 0 && (
                  <span className="absolute top-3 start-3 px-2.5 py-1 rounded-full bg-black/60 text-white text-xs font-semibold">
                    {active + 1} / {images.length}
                  </span>
                )}
                {images.length > 1 && (
                  <>
                    <button onClick={prev} aria-label="Previous"
                      className="absolute top-1/2 -translate-y-1/2 start-3 grid place-items-center w-9 h-9 rounded-full bg-background/85 backdrop-blur border border-border hover:bg-background">
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button onClick={next} aria-label="Next"
                      className="absolute top-1/2 -translate-y-1/2 end-3 grid place-items-center w-9 h-9 rounded-full bg-background/85 backdrop-blur border border-border hover:bg-background">
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>
              {images.length > 1 && (
                <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {images.map((src, i) => (
                    <button key={i} onClick={() => setActive(i)}
                      className={`shrink-0 w-20 h-[60px] rounded overflow-hidden border-2 ${i === active ? "border-gold" : "border-transparent"}`}>
                      <img src={src} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* ===== RIGHT PANEL (mobile order 2, desktop col2 sticky) ===== */}
            <aside className="order-2 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-24 space-y-5 min-w-0">
              <div>
                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${st.cls}`}>
                  {lang === "ar" ? st.ar : st.en}
                </span>
                <h1 className="mt-3 text-2xl lg:text-3xl font-bold leading-tight break-words">{title}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {veh.year}{veh.body_type ? ` • ${veh.body_type}` : ""}
                </p>
              </div>

              {/* Price block */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      {lang === "ar" ? "السعر التقديري" : "Estimated Price"}
                    </div>
                    <div className="mt-0.5 text-2xl font-bold text-gold leading-tight break-words">
                      {livePriceSar != null ? `SAR ${livePriceSar.toLocaleString()}` : "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      {lang === "ar" ? "ما يعادل بالدولار" : "USD Equivalent"}
                    </div>
                    <div className="mt-0.5 text-2xl font-bold text-gold leading-tight break-words">
                      {livePriceUsd != null ? `$ ${livePriceUsd.toLocaleString()}` : "—"}
                    </div>
                  </div>
                </div>
                {exchangeRate && (
                  <div className="mt-3 text-xs text-muted-foreground">
                    {lang === "ar"
                      ? `السعر: 1 وون = ${exchangeRate.sar.toFixed(6)} ريال`
                      : `Rate: 1 KRW = ${exchangeRate.sar.toFixed(6)} SAR`}
                  </div>
                )}
              </div>

              {/* Quick specs 2x2 */}
              <div className="grid grid-cols-2 gap-3">
                <QuickSpec icon={Gauge} label={lang === "ar" ? "المسافة" : "Mileage"} value={mileageLabel} />
                <QuickSpec icon={Zap} label={lang === "ar" ? "المحرك" : "Engine"} value={veh.engine_cc ? `${fmt(Number(veh.engine_cc))} cc` : "—"} />
                <QuickSpec icon={Settings2} label={lang === "ar" ? "الناقل" : "Transmission"} value={veh.transmission ?? "—"} />
                <QuickSpec icon={Navigation} label={lang === "ar" ? "الدفع" : "Drive type"} value={veh.drive_type ?? "—"} />
              </div>

              {/* Action buttons */}
              <div className="flex flex-col gap-3">
                {canReserve && (
                  <button onClick={reserveNow} disabled={reserving}
                    className="inline-flex items-center justify-center gap-2 w-full h-12 rounded-xl bg-gold text-gold-foreground font-bold text-sm hover:opacity-90 disabled:opacity-60">
                    <BadgeCheck className="w-4 h-4" />
                    {reserving ? "…" : (lang === "ar" ? `احجز هذه السيارة · ${fmt(depositSAR)} ر.س` : "Reserve This Car")}
                  </button>
                )}
                <a href={waLink(inquireMsg, WA_NUMBER)} target="_blank" rel="noopener"
                  className="inline-flex items-center justify-center gap-2 w-full h-12 rounded-xl border border-whatsapp text-whatsapp font-bold text-sm hover:bg-whatsapp hover:text-white transition-colors">
                  <MessageCircle className="w-4 h-4" /> {lang === "ar" ? "استفسار عبر واتساب" : "Inquire on WhatsApp"}
                </a>
                <a href={waLink(inspectMsg, WA_NUMBER)} target="_blank" rel="noopener"
                  className="inline-flex items-center justify-center gap-2 w-full h-11 rounded-xl border border-border font-bold text-sm hover:border-gold">
                  <Search className="w-4 h-4" /> {lang === "ar" ? "طلب فحص" : "Request Inspection"}
                </a>
              </div>
            </aside>

            {/* ===== LEFT DETAILS (mobile order 3, desktop col1 row2) ===== */}
            <div className="order-3 lg:col-start-1 lg:row-start-2 min-w-0 space-y-10">
              {/* Specs */}
              <section>
                <SectionTitle>{lang === "ar" ? "مواصفات المركبة" : "Vehicle Specifications"}</SectionTitle>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {specs.map((s, i) => {
                    const Icon = s.icon;
                    return (
                      <div key={i} className="rounded-lg border border-border bg-card p-4">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground uppercase tracking-wide">
                          <Icon className="w-3.5 h-3.5" /> {s.label}
                        </div>
                        {s.label === "VIN" ? (
                          <div className="mt-1">
                            <span className="text-sm font-semibold blur-sm select-none">{s.value}</span>
                            <div className="mt-1 text-[10px] text-muted-foreground">
                              {lang === "ar" ? "تواصل معنا لمعرفة رقم الهيكل" : "Contact us for VIN details"}
                            </div>
                          </div>
                        ) : (
                          <div className="mt-1 text-sm font-semibold break-words">{s.value}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Description */}
              {description && (
                <section>
                  <SectionTitle>{lang === "ar" ? "الوصف" : "Description"}</SectionTitle>
                  <div className="rounded-lg border border-border bg-card p-5 text-sm leading-relaxed whitespace-pre-line">
                    {description}
                  </div>
                </section>
              )}

              {/* Features & options */}
              {options.length > 0 && (
                <section>
                  <SectionTitle>{lang === "ar" ? "المميزات والخيارات" : "Features & Options"}</SectionTitle>
                  <div className="rounded-lg border border-border bg-card p-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {options.map((opt) => (
                      <div key={opt} className="flex items-center gap-2 text-sm">
                        <Check className="w-4 h-4 text-green-600 shrink-0" /> <span className="min-w-0 break-words">{opt}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Vehicle history + damage diagram */}
              {(historyTone || hasInspectionData || veh.public_notes) && (
                <section>
                  <SectionTitle>{lang === "ar" ? "تاريخ المركبة" : "Vehicle History"}</SectionTitle>
                  {historyTone && (
                    <div className={`rounded-lg border p-4 flex items-center gap-2 text-sm font-semibold ${historyTone.cls}`}>
                      <historyTone.Icon className="w-5 h-5 shrink-0" />
                      <span className="min-w-0 break-words">{lang === "ar" ? historyTone.ar : historyTone.en}</span>
                    </div>
                  )}
                  {hasInspectionData && (
                    <div className="mt-3">
                      <p className="mb-3 text-sm text-muted-foreground leading-relaxed">
                        {lang === "ar"
                          ? "مخطط الفحص يوضح الألواح التي تم إصلاحها أو استبدالها. خريطة نظيفة تعني عدم وجود أضرار مسجّلة."
                          : "The inspection map shows panels that were repaired or replaced. A clean map means no recorded damage."}
                      </p>
                      <CarDamageDiagram items={veh.body_damage ?? []} lang={lang} />
                    </div>
                  )}
                  {veh.public_notes && (
                    <div className="mt-3 rounded-lg border border-border bg-card p-4 text-sm leading-relaxed whitespace-pre-line">
                      {veh.public_notes}
                    </div>
                  )}
                </section>
              )}

              {/* Inspection & registration */}
              {veh.inspection_info && (veh.vin || veh.inspection_info.inspectionValidUntil || veh.inspection_info.engineType) && (
                <section>
                  <SectionTitle>{lang === "ar" ? "الفحص والتسجيل" : "Inspection & Registration"}</SectionTitle>
                  <div className="rounded-lg border border-border bg-card divide-y divide-border text-sm">
                    {veh.vin && (
                      <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <span className="text-muted-foreground">VIN</span>
                        <span className="font-semibold text-end blur-sm select-none" title={lang === "ar" ? "تواصل معنا لمعرفة رقم الهيكل" : "Contact us for VIN details"}>{veh.vin}</span>
                      </div>
                    )}
                    {veh.inspection_info.firstRegistration && <DataRow k={lang === "ar" ? "أول تسجيل" : "First registration"} v={fmtDate(veh.inspection_info.firstRegistration)} />}
                    {veh.inspection_info.inspectionValidFrom && <DataRow k={lang === "ar" ? "الفحص من" : "Inspection valid from"} v={fmtDate(veh.inspection_info.inspectionValidFrom)} />}
                    {veh.inspection_info.inspectionValidUntil && <DataRow k={lang === "ar" ? "الفحص حتى" : "Inspection valid until"} v={fmtDate(veh.inspection_info.inspectionValidUntil)} />}
                    {veh.inspection_info.engineType && <DataRow k={lang === "ar" ? "نوع المحرك" : "Engine type"} v={veh.inspection_info.engineType} />}
                    {veh.inspection_info.warrantyType && <DataRow k={lang === "ar" ? "نوع الضمان" : "Warranty type"} v={veh.inspection_info.warrantyType} />}
                    {veh.inspection_info.inspectionNumber && <DataRow k={lang === "ar" ? "رقم الفحص" : "Inspection No."} v={String(veh.inspection_info.inspectionNumber)} />}
                  </div>
                </section>
              )}

              {/* Engine diagnostics */}
              {veh.engine_diagnostics && (veh.engine_diagnostics.selfDiagnosis || veh.engine_diagnostics.oilLeakage || veh.engine_diagnostics.coolantLeakage) && (
                <section>
                  <SectionTitle>{lang === "ar" ? "تشخيص المحرك" : "Engine Diagnostics"}</SectionTitle>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <DiagCard label={lang === "ar" ? "التشخيص الذاتي" : "Self-diagnosis"} value={veh.engine_diagnostics.selfDiagnosis} />
                    <DiagCard label={lang === "ar" ? "تسرب الزيت" : "Oil leakage"} value={veh.engine_diagnostics.oilLeakage} />
                    <DiagCard label={lang === "ar" ? "تسرب سائل التبريد" : "Coolant leakage"} value={veh.engine_diagnostics.coolantLeakage} />
                  </div>
                </section>
              )}

              {/* Insurance history */}
              {veh.insurance && (Number(veh.insurance.totalIncidents) > 0 || Number(veh.insurance.totalDamageAmount) > 0 || Number(veh.insurance.ownerChangeCnt) > 0) && (
                <section>
                  <SectionTitle>{lang === "ar" ? "سجل التأمين" : "Insurance History"}</SectionTitle>
                  <div className="rounded-lg border border-border bg-card divide-y divide-border text-sm">
                    {veh.insurance.totalIncidents != null && <DataRow k={lang === "ar" ? "عدد الحوادث" : "Total incidents"} v={String(veh.insurance.totalIncidents)} />}
                    {veh.insurance.totalDamageAmount != null && <DataRow k={lang === "ar" ? "إجمالي الأضرار" : "Total damage"} v={`₩${fmt(Number(veh.insurance.totalDamageAmount))}`} />}
                    {veh.insurance.ownCarDamage?.amount != null && <DataRow k={lang === "ar" ? "ضرر السيارة" : "Own car damage"} v={`₩${fmt(Number(veh.insurance.ownCarDamage.amount))} (${veh.insurance.ownCarDamage.count ?? 0})`} />}
                    {veh.insurance.otherCarLiability?.amount != null && <DataRow k={lang === "ar" ? "أضرار الطرف الآخر" : "Other-car liability"} v={`₩${fmt(Number(veh.insurance.otherCarLiability.amount))} (${veh.insurance.otherCarLiability.count ?? 0})`} />}
                    {veh.insurance.ownerChangeCnt != null && <DataRow k={lang === "ar" ? "تغييرات الملكية" : "Owner changes"} v={String(veh.insurance.ownerChangeCnt)} />}
                    {veh.insurance.totalLossCnt != null && <DataRow k={lang === "ar" ? "خسارة كلية" : "Total-loss count"} v={String(veh.insurance.totalLossCnt)} />}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}

function QuickSpec({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground uppercase tracking-wide">
        <Icon className="w-3.5 h-3.5" /> {label}
      </div>
      <div className="mt-0.5 text-sm font-semibold break-words">{value}</div>
    </div>
  );
}

function fmtDate(d?: string | null): string {
  if (!d) return "—";
  const s = String(d);
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  return s;
}

function DataRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2.5">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-semibold text-end break-words min-w-0">{v}</span>
    </div>
  );
}

function DiagCard({ label, value }: { label: string; value: string | null }) {
  const v = value ?? "—";
  const good = /none|good|normal|정상|없음/i.test(v);
  const na = v === "—" || /n\/a/i.test(v);
  const cls = na ? "text-muted-foreground" : good ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400";
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="text-[11px] text-muted-foreground uppercase tracking-wide">{label}</div>
      <div className={`mt-0.5 text-sm font-semibold break-words ${cls}`}>{v}</div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <PageLayout>
      <div className="overflow-x-hidden">
        <div className="mx-auto max-w-7xl px-4 md:px-6 lg:px-8 pt-5 lg:pt-8 pb-16 animate-pulse">
          <div className="h-3 w-40 rounded bg-surface-elevated mb-4" />
          <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6 lg:gap-10 items-start">
            <section className="order-1 lg:col-start-1 lg:row-start-1">
              <div className="rounded-lg bg-surface-elevated aspect-[4/3]" />
              <div className="mt-3 flex gap-2">
                {Array.from({ length: 5 }).map((_, i) => <div key={i} className="w-20 h-[60px] rounded bg-surface-elevated" />)}
              </div>
            </section>
            <aside className="order-2 lg:col-start-2 lg:row-start-1 space-y-4">
              <div className="h-6 w-24 rounded-full bg-surface-elevated" />
              <div className="h-8 w-3/4 rounded bg-surface-elevated" />
              <div className="h-28 rounded-xl bg-surface-elevated" />
              <div className="grid grid-cols-2 gap-3">
                {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-14 rounded-lg bg-surface-elevated" />)}
              </div>
              <div className="h-12 rounded-xl bg-surface-elevated" />
              <div className="h-12 rounded-xl bg-surface-elevated" />
            </aside>
            <div className="order-3 lg:col-start-1 lg:row-start-2">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {Array.from({ length: 9 }).map((_, i) => <div key={i} className="h-[72px] rounded-lg bg-surface-elevated" />)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageLayout>
  );
}
