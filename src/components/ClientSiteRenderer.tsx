import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Clock,
  Globe,
  Mail,
  MapPin,
  Phone,
} from 'lucide-react';
import type {
  DynamicSection,
  SiteMode,
  WebsiteAccent,
  WebsiteContent,
  WebsiteTemplateId,
  WebsiteThemeConfig,
} from '../types/cms';
import { submitPublicInquiry } from '../services/api';

interface ClientSiteRendererProps {
  slug: string;
  siteMode?: SiteMode;
  templateId: WebsiteTemplateId;
  status: 'live' | 'draft';
  themeConfig: WebsiteThemeConfig;
  content: WebsiteContent;
  previewDevice?: 'desktop' | 'mobile';
  standalone?: boolean;
  onExitStandalone?: () => void;
  allowInquirySubmission?: boolean;
}

const ACCENT_MAP: Record<
  WebsiteAccent,
  {
    button: string;
    buttonText: string;
    subtleText: string;
    subtleTextDark: string;
    bannerBg: string;
    lightWash: string;
    darkWash: string;
    lightGrid: string;
    darkGrid: string;
  }
> = {
  cobalt: {
    button: 'bg-blue-700 hover:bg-blue-800',
    buttonText: 'text-white',
    subtleText: 'text-blue-700',
    subtleTextDark: 'text-blue-400',
    bannerBg: 'bg-blue-950 text-blue-50',
    lightWash:
      'radial-gradient(ellipse 75% 42% at 15% 0%, rgba(37, 99, 235, 0.11), transparent 65%), radial-gradient(ellipse 65% 40% at 88% 85%, rgba(14, 165, 233, 0.08), transparent 60%)',
    darkWash:
      'radial-gradient(ellipse 75% 42% at 15% 0%, rgba(37, 99, 235, 0.24), transparent 65%), radial-gradient(ellipse 65% 40% at 88% 85%, rgba(56, 189, 248, 0.14), transparent 60%)',
    lightGrid: 'rgba(29, 78, 216, 0.045)',
    darkGrid: 'rgba(148, 163, 184, 0.075)',
  },
  emerald: {
    button: 'bg-emerald-700 hover:bg-emerald-800',
    buttonText: 'text-white',
    subtleText: 'text-emerald-700',
    subtleTextDark: 'text-emerald-400',
    bannerBg: 'bg-emerald-950 text-emerald-50',
    lightWash:
      'radial-gradient(ellipse 75% 42% at 15% 0%, rgba(16, 185, 129, 0.11), transparent 65%), radial-gradient(ellipse 65% 40% at 88% 85%, rgba(20, 184, 166, 0.08), transparent 60%)',
    darkWash:
      'radial-gradient(ellipse 75% 42% at 15% 0%, rgba(16, 185, 129, 0.22), transparent 65%), radial-gradient(ellipse 65% 40% at 88% 85%, rgba(45, 212, 191, 0.12), transparent 60%)',
    lightGrid: 'rgba(6, 95, 70, 0.045)',
    darkGrid: 'rgba(110, 231, 183, 0.07)',
  },
  amber: {
    button: 'bg-amber-700 hover:bg-amber-800',
    buttonText: 'text-white',
    subtleText: 'text-amber-800',
    subtleTextDark: 'text-amber-300',
    bannerBg: 'bg-stone-900 text-amber-100',
    lightWash:
      'radial-gradient(ellipse 75% 42% at 15% 0%, rgba(217, 119, 6, 0.11), transparent 65%), radial-gradient(ellipse 65% 40% at 88% 85%, rgba(180, 83, 9, 0.08), transparent 60%)',
    darkWash:
      'radial-gradient(ellipse 75% 42% at 15% 0%, rgba(217, 119, 6, 0.22), transparent 65%), radial-gradient(ellipse 65% 40% at 88% 85%, rgba(245, 158, 11, 0.12), transparent 60%)',
    lightGrid: 'rgba(146, 64, 14, 0.045)',
    darkGrid: 'rgba(214, 180, 140, 0.075)',
  },
  slate: {
    button: 'bg-slate-900 hover:bg-slate-800',
    buttonText: 'text-white',
    subtleText: 'text-slate-700',
    subtleTextDark: 'text-slate-300',
    bannerBg: 'bg-slate-900 text-slate-100',
    lightWash:
      'radial-gradient(ellipse 75% 42% at 15% 0%, rgba(100, 116, 139, 0.10), transparent 65%), radial-gradient(ellipse 65% 40% at 88% 85%, rgba(148, 163, 184, 0.10), transparent 60%)',
    darkWash:
      'radial-gradient(ellipse 75% 42% at 15% 0%, rgba(148, 163, 184, 0.16), transparent 65%), radial-gradient(ellipse 65% 40% at 88% 85%, rgba(59, 130, 246, 0.10), transparent 60%)',
    lightGrid: 'rgba(15, 23, 42, 0.045)',
    darkGrid: 'rgba(148, 163, 184, 0.07)',
  },
  terracotta: {
    button: 'bg-orange-700 hover:bg-orange-800',
    buttonText: 'text-white',
    subtleText: 'text-orange-700',
    subtleTextDark: 'text-orange-300',
    bannerBg: 'bg-stone-900 text-orange-50',
    lightWash:
      'radial-gradient(ellipse 75% 42% at 15% 0%, rgba(234, 88, 12, 0.10), transparent 65%), radial-gradient(ellipse 65% 40% at 88% 85%, rgba(217, 119, 6, 0.08), transparent 60%)',
    darkWash:
      'radial-gradient(ellipse 75% 42% at 15% 0%, rgba(225, 29, 72, 0.20), transparent 65%), radial-gradient(ellipse 65% 40% at 88% 85%, rgba(217, 107, 132, 0.13), transparent 60%)',
    lightGrid: 'rgba(120, 53, 15, 0.045)',
    darkGrid: 'rgba(229, 175, 192, 0.07)',
  },
};

export const ClientSiteRenderer: React.FC<ClientSiteRendererProps> = ({
  slug,
  siteMode = 'basic',
  templateId,
  status,
  themeConfig,
  content,
  previewDevice = 'desktop',
  standalone = false,
  onExitStandalone,
  allowInquirySubmission = true,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitDone, setSubmitDone] = useState(false);

  // Interactive states for dynamic sections & whole-site inquiry routing
  const [showcaseCategories, setShowcaseCategories] = useState<
    Record<string, string>
  >({});
  const [openFaqIds, setOpenFaqIds] = useState<Record<string, boolean>>({});
  const [selectedInquiryTopic, setSelectedInquiryTopic] = useState<string>('');

  const isDarkSite = themeConfig.surfaceMode === 'dark';
  const accent = ACCENT_MAP[themeConfig.accentColor] || ACCENT_MAP.slate;
  const isMobile = previewDevice === 'mobile';

  const radiusClass =
    themeConfig.cornerStyle === 'sharp'
      ? 'rounded-none'
      : themeConfig.cornerStyle === 'soft'
      ? 'rounded-2xl'
      : 'rounded-lg';

  const btnRadiusClass =
    themeConfig.cornerStyle === 'sharp'
      ? 'rounded-none'
      : themeConfig.cornerStyle === 'soft'
      ? 'rounded-xl'
      : 'rounded-md';

  const headingFontClass =
    themeConfig.typographyStyle === 'editorial'
      ? 'font-editorial'
      : 'font-display';

  const visibleDynamicSections = useMemo(
    () =>
      siteMode === 'dynamic'
        ? (content.dynamicSections || []).filter((s) => s.visible !== false)
        : [],
    [siteMode, content.dynamicSections]
  );

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitDone(false);

    if (!senderName.trim() || !senderEmail.trim() || !message.trim()) {
      setSubmitError('Please fill out your name, email, and message.');
      return;
    }

    if (!allowInquirySubmission) {
      setSubmitDone(true);
      setSenderName('');
      setSenderEmail('');
      setMessage('');
      return;
    }

    try {
      setSubmitting(true);
      await submitPublicInquiry(slug, {
        senderName: senderName.trim(),
        senderEmail: senderEmail.trim(),
        message: message.trim(),
      });
      setSubmitDone(true);
      setSenderName('');
      setSenderEmail('');
      setMessage('');
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Could not send inquiry.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(`site-${slug}-${sectionId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const inquireWithTopic = (topic: string) => {
    setSelectedInquiryTopic(topic);
    if (!message.trim()) {
      setMessage(`Hello ${content.companyName}, I would like more details regarding ${topic}.`);
    }
    scrollToSection('contact');
  };

  const renderDynamicSection = (sec: DynamicSection) => {
    const surfaceBg = isDarkSite
      ? 'border-slate-800 bg-slate-900/60'
      : 'border-slate-200 bg-white';
    const altBg = isDarkSite
      ? 'border-slate-800 bg-slate-900/35'
      : 'border-slate-200 bg-stone-50/70';

    if (sec.type === 'metrics') {
      return (
        <section
          key={sec.id}
          className={`border-t px-6 py-12 ${
            isDarkSite ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <div className="mx-auto max-w-6xl">
            <div className="mb-6">
              <h2 className={`${headingFontClass} text-xl font-semibold`}>
                {sec.heading}
              </h2>
              {sec.subheading && (
                <p
                  className={`mt-1 text-sm ${
                    isDarkSite ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  {sec.subheading}
                </p>
              )}
            </div>
            <div
              className={`grid gap-5 ${
                isMobile ? 'grid-cols-1' : 'md:grid-cols-3'
              }`}
            >
              {sec.items.map((item) => (
                <div
                  key={item.id}
                  className={`border p-5 ${radiusClass} ${surfaceBg}`}
                >
                  <p
                    className={`font-mono-tabular text-3xl font-semibold ${
                      isDarkSite ? accent.subtleTextDark : accent.subtleText
                    }`}
                  >
                    {item.badgeOrValue || '—'}
                  </p>
                  <p className="mt-2 text-sm font-semibold">{item.title}</p>
                  <p
                    className={`mt-1 text-xs leading-relaxed ${
                      isDarkSite ? 'text-slate-400' : 'text-slate-600'
                    }`}
                  >
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }

    if (sec.type === 'showcase') {
      const categories = Array.from(
        new Set(
          sec.items
            .map((i) => (i.category || '').trim())
            .filter(Boolean)
        )
      );
      const selectedCat = showcaseCategories[sec.id] || 'All';
      const filteredItems =
        selectedCat === 'All'
          ? sec.items
          : sec.items.filter(
              (i) => (i.category || '').trim() === selectedCat
            );

      return (
        <section
          key={sec.id}
          id={`site-${slug}-dyn-${sec.type}`}
          className={`border-t px-6 py-12 ${altBg}`}
        >
          <div className="mx-auto max-w-6xl">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className={`${headingFontClass} text-2xl font-semibold`}>
                  {sec.heading}
                </h2>
                {sec.subheading && (
                  <p
                    className={`mt-1 text-sm ${
                      isDarkSite ? 'text-slate-400' : 'text-slate-600'
                    }`}
                  >
                    {sec.subheading}
                  </p>
                )}
              </div>

              {categories.length > 0 && (
                <div
                  className={`flex flex-wrap items-center gap-1 border p-1 ${btnRadiusClass} ${
                    isDarkSite
                      ? 'border-slate-800 bg-slate-950'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  {['All', ...categories].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setShowcaseCategories((prev) => ({
                          ...prev,
                          [sec.id]: cat,
                        }))
                      }
                      className={`px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${btnRadiusClass} ${
                        selectedCat === cat
                          ? `${accent.button} ${accent.buttonText}`
                          : isDarkSite
                          ? 'text-slate-300 hover:text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div
              className={`grid gap-6 ${
                isMobile ? 'grid-cols-1' : 'md:grid-cols-3'
              }`}
            >
              {filteredItems.map((item) => (
                <article
                  key={item.id}
                  className={`border p-6 flex flex-col justify-between ${radiusClass} ${surfaceBg}`}
                >
                  <div>
                    <div
                      className={`flex items-center justify-between gap-2 text-xs font-mono-tabular ${
                        isDarkSite ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      <span>{item.category || 'Featured'}</span>
                      {item.badgeOrValue && <span>{item.badgeOrValue}</span>}
                    </div>
                    <h3
                      className={`${headingFontClass} mt-3 text-base font-semibold`}
                    >
                      {item.title}
                    </h3>
                    <p
                      className={`mt-2 text-sm leading-relaxed ${
                        isDarkSite ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {item.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => inquireWithTopic(item.title)}
                    className={`mt-4 self-start text-xs font-medium hover:underline cursor-pointer ${
                      isDarkSite ? accent.subtleTextDark : accent.subtleText
                    }`}
                  >
                    Ask about this →
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>
      );
    }

    if (sec.type === 'pricing') {
      return (
        <section
          key={sec.id}
          id={`site-${slug}-dyn-${sec.type}`}
          className={`border-t px-6 py-12 ${
            isDarkSite ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <div className="mx-auto max-w-6xl">
            <div className="mb-8">
              <h2 className={`${headingFontClass} text-2xl font-semibold`}>
                {sec.heading}
              </h2>
              {sec.subheading && (
                <p
                  className={`mt-1 text-sm ${
                    isDarkSite ? 'text-slate-400' : 'text-slate-600'
                  }`}
                >
                  {sec.subheading}
                </p>
              )}
            </div>

            <div
              className={`grid gap-6 ${
                isMobile ? 'grid-cols-1' : 'md:grid-cols-3'
              }`}
            >
              {sec.items.map((item) => (
                <div
                  key={item.id}
                  className={`border p-6 flex flex-col justify-between ${radiusClass} ${surfaceBg}`}
                >
                  <div>
                    <h3 className={`${headingFontClass} text-base font-semibold`}>
                      {item.title}
                    </h3>
                    {item.subtitle && (
                      <p
                        className={`mt-1 text-xs ${
                          isDarkSite ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {item.subtitle}
                      </p>
                    )}
                    <p
                      className={`mt-4 font-mono-tabular text-2xl font-semibold ${
                        isDarkSite ? accent.subtleTextDark : accent.subtleText
                      }`}
                    >
                      {item.badgeOrValue || 'Custom'}
                    </p>
                    <p
                      className={`mt-3 text-sm leading-relaxed ${
                        isDarkSite ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {item.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      inquireWithTopic(
                        `${item.title}${
                          item.badgeOrValue ? ` (${item.badgeOrValue})` : ''
                        }`
                      )
                    }
                    className={`mt-6 w-full py-2 text-xs font-medium transition-colors cursor-pointer ${btnRadiusClass} ${accent.button} ${accent.buttonText}`}
                  >
                    Inquire About {item.title}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      );
    }

    if (sec.type === 'testimonials') {
      return (
        <section key={sec.id} className={`border-t px-6 py-12 ${altBg}`}>
          <div className="mx-auto max-w-6xl">
            <h2 className={`${headingFontClass} text-2xl font-semibold`}>
              {sec.heading}
            </h2>
            {sec.subheading && (
              <p
                className={`mt-1 text-sm ${
                  isDarkSite ? 'text-slate-400' : 'text-slate-600'
                }`}
              >
                {sec.subheading}
              </p>
            )}
            <div
              className={`mt-8 grid gap-6 ${
                isMobile ? 'grid-cols-1' : 'md:grid-cols-2'
              }`}
            >
              {sec.items.map((item) => (
                <blockquote
                  key={item.id}
                  className={`border p-6 ${radiusClass} ${surfaceBg}`}
                >
                  <p
                    className={`text-sm leading-relaxed ${
                      isDarkSite ? 'text-slate-200' : 'text-slate-700'
                    }`}
                  >
                    “{item.description}”
                  </p>
                  <footer className="mt-4 text-xs">
                    <span className="font-semibold">{item.title}</span>
                    {item.subtitle && (
                      <span
                        className={`ml-2 ${
                          isDarkSite ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        · {item.subtitle}
                      </span>
                    )}
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      );
    }

    if (sec.type === 'faq') {
      return (
        <section
          key={sec.id}
          id={`site-${slug}-dyn-${sec.type}`}
          className={`border-t px-6 py-12 ${
            isDarkSite ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <div className="mx-auto max-w-4xl">
            <h2 className={`${headingFontClass} text-2xl font-semibold`}>
              {sec.heading}
            </h2>
            {sec.subheading && (
              <p
                className={`mt-1 text-sm ${
                  isDarkSite ? 'text-slate-400' : 'text-slate-600'
                }`}
              >
                {sec.subheading}
              </p>
            )}

            <div
              className={`mt-6 divide-y border ${radiusClass} ${
                isDarkSite
                  ? 'divide-slate-800 border-slate-800 bg-slate-900/50'
                  : 'divide-slate-200 border-slate-200 bg-white'
              }`}
            >
              {sec.items.map((item) => {
                const isOpen = Boolean(openFaqIds[item.id]);
                return (
                  <div key={item.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenFaqIds((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium cursor-pointer"
                    >
                      <span>{item.title}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    {isOpen && (
                      <div
                        className={`px-5 pb-4 text-sm leading-relaxed ${
                          isDarkSite ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        {item.description}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      );
    }

    // callout
    return (
      <section key={sec.id} className={`border-t px-6 py-10 ${altBg}`}>
        <div
          className={`mx-auto max-w-6xl border p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6 ${radiusClass} ${surfaceBg}`}
        >
          <div className="max-w-2xl">
            <h2 className={`${headingFontClass} text-xl font-semibold`}>
              {sec.heading}
            </h2>
            <p
              className={`mt-1.5 text-sm ${
                isDarkSite ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              {sec.items[0]?.description || sec.subheading}
            </p>
          </div>
          <button
            type="button"
            onClick={() => inquireWithTopic(sec.heading)}
            className={`px-5 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${btnRadiusClass} ${accent.button} ${accent.buttonText}`}
          >
            {sec.items[0]?.badgeOrValue || content.heroCtaLabel || 'Book Now'}
          </button>
        </div>
      </section>
    );
  };

  const heroImageBlock = (
    <div
      className={`h-full min-h-[260px] overflow-hidden border ${radiusClass} ${
        isDarkSite
          ? 'border-slate-800 bg-slate-900'
          : 'border-slate-200 bg-stone-100'
      }`}
    >
      {content.heroImageUrl && !imgFailed ? (
        <img
          src={content.heroImageUrl}
          alt={content.companyName}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover aspect-[16/10]"
        />
      ) : (
        <div className="flex h-full min-h-[260px] flex-col items-center justify-center p-8 text-center">
          <Globe
            className={`h-8 w-8 mb-2 ${
              isDarkSite ? 'text-slate-600' : 'text-slate-400'
            }`}
            aria-hidden="true"
          />
          <p className="text-sm font-medium">{content.companyName}</p>
          <p
            className={`mt-1 text-xs ${
              isDarkSite ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            {content.tagline}
          </p>
        </div>
      )}
    </div>
  );

  const hasBespokeHtml =
    typeof content.generatedHtml === 'string' &&
    content.generatedHtml.trim().length > 120;

  const enrichedGeneratedHtml = useMemo(() => {
    const raw = (content.generatedHtml || '').trim();
    if (!raw || raw.length <= 120) return '';
    if (typeof window === 'undefined') return raw;
    const origin = window.location.origin;
    return raw
      .replace(/(["'(])\/src\/assets\/images\//g, `$1${origin}/src/assets/images/`)
      .replace(/(['"])\/api\/public\/sites\//g, `$1${origin}/api/public/sites/`);
  }, [content.generatedHtml]);

  if (hasBespokeHtml) {
    return (
      <div
        className={`${
          isMobile
            ? 'max-w-[390px] mx-auto border-x border-slate-200'
            : 'w-full'
        } ${standalone ? 'min-h-screen flex flex-col' : 'h-full flex flex-col'} bg-white`}
      >
        {standalone && onExitStandalone && (
          <div className="border-b border-slate-200 bg-white px-6 py-2.5 text-xs text-slate-600 shrink-0">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
              <button
                type="button"
                onClick={onExitStandalone}
                className="inline-flex items-center gap-1.5 font-medium text-slate-800 hover:text-blue-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Return to Studio</span>
              </button>
              <div className="flex items-center gap-2 font-mono-tabular text-[11px] text-slate-500">
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                <span>/{slug}</span>
                {content.designArchetype && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{content.designArchetype}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>
                  {status === 'live' ? 'Published Live' : 'Staging Preview'}
                </span>
              </div>
            </div>
          </div>
        )}

        <iframe
          title={content.companyName}
          srcDoc={enrichedGeneratedHtml}
          sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups"
          className={`w-full border-0 bg-white ${
            standalone
              ? onExitStandalone
                ? 'flex-1 min-h-[calc(100vh-41px)]'
                : 'min-h-screen'
              : 'flex-1 h-full min-h-[560px]'
          }`}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        backgroundImage: `${isDarkSite ? accent.darkWash : accent.lightWash}, linear-gradient(to right, ${
          isDarkSite ? accent.darkGrid : accent.lightGrid
        } 1px, transparent 1px), linear-gradient(to bottom, ${
          isDarkSite ? accent.darkGrid : accent.lightGrid
        } 1px, transparent 1px)`,
        backgroundSize: '100% 100%, 48px 48px, 48px 48px',
      }}
      className={`${
        isMobile ? 'max-w-[390px] mx-auto border-x' : 'w-full'
      } ${
        isDarkSite
          ? 'bg-[#090D16] text-slate-100 border-slate-800'
          : 'bg-[#FAF9F6] text-slate-900 border-slate-200'
      } min-h-full transition-colors duration-150`}
    >
      {standalone && onExitStandalone && (
        <div className="border-b border-slate-200 bg-slate-50 px-6 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <button
              type="button"
              onClick={onExitStandalone}
              className="inline-flex items-center gap-1.5 font-medium text-slate-800 hover:text-blue-700 dark:text-slate-200 dark:hover:text-blue-400 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Return to Admin Studio</span>
            </button>
            <div className="flex items-center gap-2 font-mono-tabular text-[11px] text-slate-500">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>/{slug}</span>
              <span aria-hidden="true">·</span>
              <span>
                {siteMode === 'dynamic' ? 'Dynamic Site' : 'Basic Site'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {status === 'live' ? 'Published Live' : 'Staging Preview'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Announcement Banner */}
      {content.announcementText.trim() && (
        <div className={`px-6 py-2 text-center text-xs ${accent.bannerBg}`}>
          <p className="mx-auto max-w-5xl">{content.announcementText}</p>
        </div>
      )}

      {/* Strict 3-Zone Top Bar */}
      <header
        className={`border-b px-6 py-4 ${
          isDarkSite ? 'border-slate-800' : 'border-slate-200'
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8">
          <span
            className={`${headingFontClass} text-lg font-semibold tracking-tight whitespace-nowrap shrink-0`}
          >
            {content.companyName}
          </span>

          {!isMobile && (
            <nav
              aria-label="Client site navigation"
              className={`hidden md:flex items-center gap-6 text-sm ${
                isDarkSite ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              <button
                type="button"
                onClick={() => scrollToSection('about')}
                className="hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                About
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('services')}
                className="hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {templateId === 'roastery' ? 'Menu & Supply' : 'Services'}
              </button>
              {visibleDynamicSections.some((s) => s.type === 'showcase') && (
                <button
                  type="button"
                  onClick={() => scrollToSection('dyn-showcase')}
                  className="hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Showcase
                </button>
              )}
              {visibleDynamicSections.some((s) => s.type === 'pricing') && (
                <button
                  type="button"
                  onClick={() => scrollToSection('dyn-pricing')}
                  className="hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Plans
                </button>
              )}
              {visibleDynamicSections.some((s) => s.type === 'faq') && (
                <button
                  type="button"
                  onClick={() => scrollToSection('dyn-faq')}
                  className="hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  FAQ
                </button>
              )}
              <button
                type="button"
                onClick={() => scrollToSection('hours')}
                className="hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Hours
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('contact')}
                className="hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Contact
              </button>
            </nav>
          )}

          <button
            type="button"
            onClick={() => scrollToSection('contact')}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${btnRadiusClass} ${accent.button} ${accent.buttonText}`}
          >
            {content.heroCtaLabel || 'Contact Us'}
          </button>
        </div>
      </header>

      {/* Hero Section (Adapts dynamically to heroLayout & layoutFormat) */}
      {themeConfig.heroLayout === 'overlay' ? (
        <section className="px-6 py-10">
          <div
            className={`relative mx-auto max-w-6xl overflow-hidden border ${radiusClass} ${
              isDarkSite ? 'border-slate-800' : 'border-slate-200'
            }`}
          >
            {content.heroImageUrl && !imgFailed ? (
              <img
                src={content.heroImageUrl}
                alt={content.companyName}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-[420px] w-full object-cover"
              />
            ) : (
              <div className="h-[360px] w-full bg-slate-900" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/50 to-black/25 flex items-end p-8 sm:p-12">
              <div className="max-w-2xl text-white">
                {content.tagline.trim() && (
                  <p className="mb-2 text-xs font-medium text-slate-200">
                    {content.tagline}
                  </p>
                )}
                <h1
                  className={`${headingFontClass} text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] [text-wrap:balance]`}
                >
                  {content.heroHeadline}
                </h1>
                <p className="mt-3 text-sm sm:text-base text-slate-200 leading-relaxed">
                  {content.heroSubheadline}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => scrollToSection('contact')}
                    className={`px-5 py-2.5 text-sm font-medium cursor-pointer ${btnRadiusClass} ${accent.button} ${accent.buttonText}`}
                  >
                    {content.heroCtaLabel || 'Get in Touch'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : themeConfig.heroLayout === 'centered' ? (
        <section className="px-6 py-12 md:py-16">
          <div className="mx-auto max-w-4xl text-center">
            {content.tagline.trim() && (
              <p
                className={`mb-3 text-sm font-medium ${
                  isDarkSite ? accent.subtleTextDark : accent.subtleText
                }`}
              >
                {content.tagline}
              </p>
            )}
            <h1
              className={`${headingFontClass} mx-auto max-w-3xl text-3xl md:text-5xl font-semibold tracking-tight leading-[1.1] [text-wrap:balance]`}
            >
              {content.heroHeadline}
            </h1>
            <p
              className={`mx-auto mt-5 max-w-2xl text-base leading-relaxed ${
                isDarkSite ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              {content.heroSubheadline}
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => scrollToSection('contact')}
                className={`px-6 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${btnRadiusClass} ${accent.button} ${accent.buttonText}`}
              >
                {content.heroCtaLabel || 'Get in Touch'}
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('services')}
                className={`border px-5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${btnRadiusClass} ${
                  isDarkSite
                    ? 'border-slate-700 text-slate-200 hover:bg-slate-800/60'
                    : 'border-slate-300 text-slate-800 hover:bg-slate-50'
                }`}
              >
                Explore Offerings
              </button>
            </div>
          </div>
          <div className="mx-auto mt-10 max-w-5xl">{heroImageBlock}</div>
        </section>
      ) : (
        <section className="px-6 py-12 md:py-16">
          <div
            className={`mx-auto max-w-6xl grid gap-10 items-stretch ${
              isMobile ? 'grid-cols-1' : 'lg:grid-cols-12'
            }`}
          >
            <div
              className={`flex flex-col justify-center ${
                isMobile ? '' : 'lg:col-span-6'
              }`}
            >
              {content.tagline.trim() && (
                <p
                  className={`mb-3 text-sm font-medium ${
                    isDarkSite ? accent.subtleTextDark : accent.subtleText
                  }`}
                >
                  {content.tagline}
                </p>
              )}
              <h1
                className={`${headingFontClass} text-3xl md:text-4xl lg:text-[42px] font-semibold tracking-tight leading-[1.12] [text-wrap:balance]`}
              >
                {content.heroHeadline}
              </h1>
              <p
                className={`mt-5 max-w-xl text-base leading-relaxed ${
                  isDarkSite ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                {content.heroSubheadline}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => scrollToSection('contact')}
                  className={`px-5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${btnRadiusClass} ${accent.button} ${accent.buttonText}`}
                >
                  {content.heroCtaLabel || 'Get in Touch'}
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('services')}
                  className={`border px-5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${btnRadiusClass} ${
                    isDarkSite
                      ? 'border-slate-700 text-slate-200 hover:bg-slate-800/60'
                      : 'border-slate-300 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  Explore Offerings
                </button>
              </div>
            </div>

            <div className={isMobile ? '' : 'lg:col-span-6'}>
              {heroImageBlock}
            </div>
          </div>
        </section>
      )}

      {/* Dynamic Sections appearing right after Hero when layoutFormat is showcase-grid or bold-stacked */}
      {themeConfig.layoutFormat === 'showcase-grid' &&
        visibleDynamicSections.slice(0, 1).map(renderDynamicSection)}

      {/* About Section */}
      <section
        id={`site-${slug}-about`}
        className={`border-t px-6 py-12 md:py-16 ${
          isDarkSite
            ? 'border-slate-800 bg-slate-900/40'
            : 'border-slate-200 bg-stone-50/70'
        }`}
      >
        <div
          className={`mx-auto max-w-6xl grid gap-8 ${
            isMobile ? 'grid-cols-1' : 'md:grid-cols-12'
          }`}
        >
          <div className={isMobile ? '' : 'md:col-span-5'}>
            <p
              className={`text-xs font-medium ${
                isDarkSite ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              About {content.companyName}
            </p>
            <h2
              className={`${headingFontClass} mt-2 text-2xl font-semibold tracking-tight [text-wrap:balance]`}
            >
              {content.aboutHeading}
            </h2>
          </div>
          <div className={isMobile ? '' : 'md:col-span-7'}>
            <p
              className={`text-base leading-relaxed ${
                isDarkSite ? 'text-slate-300' : 'text-slate-700'
              }`}
            >
              {content.aboutBody}
            </p>
          </div>
        </div>
      </section>

      {/* Services Section */}
      <section
        id={`site-${slug}-services`}
        className={`border-t px-6 py-12 md:py-16 ${
          isDarkSite ? 'border-slate-800' : 'border-slate-200'
        }`}
      >
        <div className="mx-auto max-w-6xl">
          <div
            className={`${
              themeConfig.layoutFormat === 'feature-rail' && !isMobile
                ? 'grid gap-10 lg:grid-cols-12 items-start'
                : 'space-y-8'
            }`}
          >
            <div
              className={
                themeConfig.layoutFormat === 'feature-rail' && !isMobile
                  ? 'lg:col-span-4'
                  : ''
              }
            >
              <p
                className={`text-xs font-medium ${
                  isDarkSite ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                Capabilities & Offerings
              </p>
              <h2
                className={`${headingFontClass} mt-1 text-2xl font-semibold tracking-tight`}
              >
                {templateId === 'roastery'
                  ? 'Menu & Coffee Programs'
                  : templateId === 'clinic'
                  ? 'Clinical Treatments'
                  : 'Core Services'}
              </h2>
            </div>

            <div
              className={`${
                themeConfig.layoutFormat === 'feature-rail' && !isMobile
                  ? 'lg:col-span-8 grid gap-5 md:grid-cols-2'
                  : `grid gap-6 ${isMobile ? 'grid-cols-1' : 'md:grid-cols-3'}`
              }`}
            >
              {content.services.map((srv, index) => (
                <article
                  key={srv.id}
                  className={`card-lift border p-6 flex flex-col justify-between ${radiusClass} ${
                    isDarkSite
                      ? 'border-slate-800 bg-slate-900/75'
                      : 'border-slate-200 bg-white/95'
                  }`}
                >
                  <div>
                    <div
                      className={`flex items-center justify-between text-xs font-mono-tabular ${
                        isDarkSite ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      <span>0{index + 1}.</span>
                      {srv.highlight && <span>{srv.highlight}</span>}
                    </div>
                    <h3
                      className={`${headingFontClass} mt-3 text-lg font-semibold`}
                    >
                      {srv.title}
                    </h3>
                    <p
                      className={`mt-2 text-sm leading-relaxed ${
                        isDarkSite ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {srv.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => inquireWithTopic(srv.title)}
                    className={`mt-4 self-start text-xs font-medium hover:underline cursor-pointer ${
                      isDarkSite ? accent.subtleTextDark : accent.subtleText
                    }`}
                  >
                    Inquire →
                  </button>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Remaining Dynamic Modules */}
      {(themeConfig.layoutFormat === 'showcase-grid'
        ? visibleDynamicSections.slice(1)
        : visibleDynamicSections
      ).map(renderDynamicSection)}

      {/* Contact & Business Hours Section */}
      <section
        id={`site-${slug}-contact`}
        className={`border-t px-6 py-12 md:py-16 ${
          isDarkSite
            ? 'border-slate-800 bg-slate-900/40'
            : 'border-slate-200 bg-stone-50/70'
        }`}
      >
        <div
          id={`site-${slug}-hours`}
          className={`mx-auto max-w-6xl grid gap-10 ${
            isMobile ? 'grid-cols-1' : 'lg:grid-cols-12'
          }`}
        >
          <div className={isMobile ? '' : 'lg:col-span-5'}>
            <h2
              className={`${headingFontClass} text-2xl font-semibold tracking-tight`}
            >
              Visit or Contact {content.companyName}
            </h2>
            <p
              className={`mt-2 text-sm leading-relaxed ${
                isDarkSite ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              Send an inquiry directly to our team or reach us during standard
              hours below.
            </p>

            <dl className="mt-6 space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <Mail
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    isDarkSite ? 'text-slate-400' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <dt className="text-xs text-slate-500">Email</dt>
                  <dd className="font-medium">{content.contact.email}</dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    isDarkSite ? 'text-slate-400' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <dt className="text-xs text-slate-500">Telephone</dt>
                  <dd className="font-medium tabular-nums">
                    {content.contact.phone}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    isDarkSite ? 'text-slate-400' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <dt className="text-xs text-slate-500">Location</dt>
                  <dd className="font-medium">{content.contact.address}</dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    isDarkSite ? 'text-slate-400' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <dt className="text-xs text-slate-500">Hours</dt>
                  <dd className="font-medium">
                    {content.contact.businessHours}
                  </dd>
                </div>
              </div>
            </dl>
          </div>

          <div className={isMobile ? '' : 'lg:col-span-7'}>
            <form
              onSubmit={handleInquirySubmit}
              className={`border p-6 space-y-4 ${radiusClass} ${
                isDarkSite
                  ? 'border-slate-800 bg-slate-900'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`${headingFontClass} text-base font-semibold`}>
                  Send a Message
                </h3>
                {selectedInquiryTopic && (
                  <button
                    type="button"
                    onClick={() => setSelectedInquiryTopic('')}
                    className={`text-xs font-medium hover:underline cursor-pointer ${
                      isDarkSite ? accent.subtleTextDark : accent.subtleText
                    }`}
                  >
                    Topic: {selectedInquiryTopic} ×
                  </button>
                )}
              </div>

              {submitError && (
                <p
                  role="alert"
                  className="rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
                >
                  {submitError}
                </p>
              )}

              {submitDone && (
                <div className="flex items-center gap-2 rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Thank you — your message was delivered to{' '}
                    {content.companyName}.
                  </span>
                </div>
              )}

              <div
                className={`grid gap-4 ${
                  isMobile ? 'grid-cols-1' : 'sm:grid-cols-2'
                }`}
              >
                <div>
                  <label className="mb-1 block text-xs font-medium opacity-80">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Alex Rivera"
                    className={`w-full border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-600/30 ${btnRadiusClass} ${
                      isDarkSite
                        ? 'border-slate-700 bg-slate-950 text-slate-100'
                        : 'border-slate-300 bg-white text-slate-900'
                    }`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium opacity-80">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder="alex@example.com"
                    className={`w-full border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-600/30 ${btnRadiusClass} ${
                      isDarkSite
                        ? 'border-slate-700 bg-slate-950 text-slate-100'
                        : 'border-slate-300 bg-white text-slate-900'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium opacity-80">
                  How can we help?
                </label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share project details or questions..."
                  className={`w-full border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-600/30 ${btnRadiusClass} ${
                    isDarkSite
                      ? 'border-slate-700 bg-slate-950 text-slate-100'
                      : 'border-slate-300 bg-white text-slate-900'
                  }`}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`px-5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${btnRadiusClass} ${accent.button} ${accent.buttonText}`}
              >
                {submitting ? 'Sending...' : 'Send Inquiry'}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer
        className={`border-t px-6 py-6 text-xs ${
          isDarkSite
            ? 'border-slate-800 text-slate-400'
            : 'border-slate-200 text-slate-500'
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <span>{content.footerNote}</span>
          <span className="font-mono-tabular">/{slug}</span>
        </div>
      </footer>
    </div>
  );
};
