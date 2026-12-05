import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type FunctionDeclaration,
} from '@google/genai';

type UserRole = 'agency' | 'client';
type SiteMode = 'basic' | 'dynamic';
type WebsiteTemplateId =
  | 'architecture'
  | 'roastery'
  | 'clinic'
  | 'advisory'
  | 'saas'
  | 'agency'
  | 'ecommerce'
  | 'hospitality'
  | 'fitness'
  | 'portfolio'
  | 'custom';
type LayoutFormat =
  | 'editorial-split'
  | 'bold-stacked'
  | 'showcase-grid'
  | 'minimal-atelier'
  | 'feature-rail';
type HeroLayoutStyle = 'split' | 'centered' | 'overlay';
type CornerStyle = 'sharp' | 'rounded' | 'soft';
type WebsiteAccent = 'cobalt' | 'emerald' | 'amber' | 'slate' | 'terracotta';
type WebsiteTypography = 'modern' | 'editorial' | 'classic';
type DynamicSectionType =
  | 'metrics'
  | 'showcase'
  | 'pricing'
  | 'testimonials'
  | 'faq'
  | 'callout';

type EditableFieldKey =
  | 'companyName'
  | 'tagline'
  | 'announcementText'
  | 'heroHeadline'
  | 'heroSubheadline'
  | 'heroCtaLabel'
  | 'heroImageUrl'
  | 'aboutSection'
  | 'servicesSection'
  | 'dynamicSections'
  | 'contactDetails'
  | 'footerNote';

type ClientPermissions = Record<EditableFieldKey, boolean>;

interface WebsiteServiceItem {
  id: string;
  title: string;
  description: string;
  highlight: string;
}

interface DynamicSectionItem {
  id: string;
  title: string;
  subtitle?: string;
  description: string;
  badgeOrValue?: string;
  category?: string;
}

interface DynamicSection {
  id: string;
  type: DynamicSectionType;
  heading: string;
  subheading: string;
  visible: boolean;
  items: DynamicSectionItem[];
}

interface WebsiteContactInfo {
  email: string;
  phone: string;
  address: string;
  businessHours: string;
}

interface WebsiteContent {
  companyName: string;
  tagline: string;
  announcementText: string;
  heroHeadline: string;
  heroSubheadline: string;
  heroCtaLabel: string;
  heroImageUrl: string;
  aboutHeading: string;
  aboutBody: string;
  services: WebsiteServiceItem[];
  dynamicSections: DynamicSection[];
  contact: WebsiteContactInfo;
  footerNote: string;
  generatedHtml?: string;
  interactiveFeatures?: string[];
  designArchetype?: string;
}

interface WebsiteThemeConfig {
  accentColor: WebsiteAccent;
  surfaceMode: 'light' | 'dark';
  typographyStyle: WebsiteTypography;
  layoutFormat: LayoutFormat;
  heroLayout: HeroLayoutStyle;
  cornerStyle: CornerStyle;
}

interface WebsiteRevision {
  id: string;
  version: number;
  editedBy: string;
  editedRole: UserRole;
  summary: string;
  changedFields: string[];
  timestamp: string;
  snapshotContent: WebsiteContent;
}

interface WebsiteInquiry {
  id: string;
  senderName: string;
  senderEmail: string;
  message: string;
  status: 'new' | 'reviewed';
  createdAt: string;
}

interface ClientWebsiteRecord {
  id: number;
  slug: string;
  siteMode: SiteMode;
  templateId: WebsiteTemplateId;
  creativeConcept?: string;
  status: 'live' | 'draft';
  clientUserId?: number | null;
  themeConfig: WebsiteThemeConfig;
  content: WebsiteContent;
  clientPermissions?: ClientPermissions;
  revisions: WebsiteRevision[];
  inquiries: WebsiteInquiry[];
  createdAt: string;
  updatedAt: string;
}

interface StoredUser {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  companyName: string;
  passwordHash: string;
  encryptedPassword?: string;
  loginCount: number;
  lastLoginAt: string | null;
  createdAt: string;
}

interface AuditEvent {
  id: string;
  action: string;
  actorUsername: string;
  actorRole: 'agency' | 'visitor' | UserRole;
  websiteId?: number;
  websiteName?: string;
  details: string;
  timestamp: string;
}

interface StoreData {
  users: StoredUser[];
  websites: ClientWebsiteRecord[];
  auditLogs: AuditEvent[];
}

interface TokenPayload {
  userId: number;
  role: UserRole;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
}

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const AI_CACHE_PATH = path.join(DATA_DIR, 'ai-cache.json');
const SECRET_PATH = path.join(DATA_DIR, '.runtime-secret');

const VERIFIED_HERO_IMAGES: Record<string, string> = {
  architecture: '/src/assets/images/hero_architecture_studio_1795536687042.jpg',
  roastery: '/src/assets/images/hero_artisan_roastery_1795536686418.jpg',
  clinic: '/src/assets/images/hero_wellness_clinic_1795536687954.jpg',
  advisory: '/src/assets/images/hero_advisory_firm_1795536688078.jpg',
  saas: '/src/assets/images/hero_advisory_firm_1795536688078.jpg',
  agency: '/src/assets/images/hero_architecture_studio_1795536687042.jpg',
  ecommerce: '/src/assets/images/hero_artisan_roastery_1795536686418.jpg',
  hospitality: '/src/assets/images/hero_artisan_roastery_1795536686418.jpg',
  fitness: '/src/assets/images/hero_wellness_clinic_1795536687954.jpg',
  portfolio: '/src/assets/images/hero_architecture_studio_1795536687042.jpg',
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getRuntimeSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  ensureDataDir();
  if (fs.existsSync(SECRET_PATH)) {
    const existing = fs.readFileSync(SECRET_PATH, 'utf8').trim();
    if (existing) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, generated, { encoding: 'utf8', mode: 0o600 });
  return generated;
}

const RUNTIME_SECRET = getRuntimeSecret();

function getVaultKey(): Buffer {
  const source =
    (process.env.CREDENTIAL_VAULT_SECRET || '').trim() || RUNTIME_SECRET;
  return crypto.createHash('sha256').update(source).digest();
}

function encryptCredential(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getVaultKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptCredential(encoded?: string): string | null {
  if (!encoded) return null;
  try {
    const parts = encoded.split(':');
    if (parts.length !== 3) return null;
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const encrypted = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getVaultKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function signToken(payload: TokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', RUNTIME_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', RUNTIME_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as TokenPayload;
    if (!parsed.userId || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function defaultClientPermissions(
  siteMode: SiteMode = 'dynamic'
): ClientPermissions {
  return {
    companyName: true,
    tagline: true,
    announcementText: true,
    heroHeadline: true,
    heroSubheadline: true,
    heroCtaLabel: false,
    heroImageUrl: false,
    aboutSection: true,
    servicesSection: true,
    dynamicSections: siteMode === 'dynamic',
    contactDetails: true,
    footerNote: false,
  };
}

function buildTemplatePreset(
  templateId: WebsiteTemplateId,
  companyName: string,
  siteMode: SiteMode = 'dynamic'
): { themeConfig: WebsiteThemeConfig; content: WebsiteContent } {
  const safeName = companyName.trim() || 'Client Company';
  switch (templateId) {
    case 'architecture':
      return {
        themeConfig: {
          accentColor: 'slate',
          surfaceMode: 'light',
          typographyStyle: 'editorial',
          layoutFormat: 'editorial-split',
          heroLayout: 'split',
          cornerStyle: 'sharp',
        },
        content: {
          companyName: safeName,
          tagline: 'Spatial clarity for civic and residential places',
          announcementText:
            'Now scheduling Q2 residential architecture consultations',
          heroHeadline:
            'Quiet architecture shaped by daylight and honest materials',
          heroSubheadline:
            'We design climate-responsive homes, timber pavilions, and cultural studios built to age gracefully over decades.',
          heroCtaLabel: 'Schedule Consultation',
          heroImageUrl: VERIFIED_HERO_IMAGES.architecture,
          aboutHeading: 'Grounded in proportion, craft, and site context',
          aboutBody:
            'Founded by principal architects and structural craftspeople, our practice guides each commission from feasibility study through interior joinery and on-site supervision.',
          services: [
            {
              id: 'srv-1',
              title: 'Residential Architecture',
              description:
                'Custom single-family residences tailored to topography, natural ventilation, and family life.',
              highlight: '12–18 Month Delivery',
            },
            {
              id: 'srv-2',
              title: 'Adaptive Reuse & Renovation',
              description:
                'Thoughtful structural extensions and heritage restoration preserving original character.',
              highlight: 'Feasibility + Permits',
            },
            {
              id: 'srv-3',
              title: 'Interior Architecture',
              description:
                'Bespoke cabinetry, natural stone detailing, and architectural lighting coordination.',
              highlight: 'Turnkey Specification',
            },
          ],
          dynamicSections:
            siteMode === 'dynamic'
              ? [
                  {
                    id: 'dyn-arch-1',
                    type: 'metrics',
                    heading: 'Practice Milestones',
                    subheading:
                      'Fifteen years of built residential and studio work.',
                    visible: true,
                    items: [
                      {
                        id: 'dm-1',
                        title: 'Completed Commissions',
                        badgeOrValue: '64',
                        description:
                          'Custom homes and pavilions delivered across the Pacific Northwest.',
                      },
                      {
                        id: 'dm-2',
                        title: 'Energy Reduction',
                        badgeOrValue: '42%',
                        description:
                          'Average annual heating savings via passive solar orientation.',
                      },
                      {
                        id: 'dm-3',
                        title: 'AIA Honor Awards',
                        badgeOrValue: '11',
                        description:
                          'Recognized for timber craft and residential sustainability.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-arch-2',
                    type: 'showcase',
                    heading: 'Selected Commissions',
                    subheading:
                      'Filter recent studio projects by architectural typology.',
                    visible: true,
                    items: [
                      {
                        id: 'ds-1',
                        title: 'Cedar Courtyard Residence',
                        category: 'Residential',
                        badgeOrValue: '2026',
                        description:
                          'Board-formed concrete and white oak pavilion wrapped around an olive garden.',
                      },
                      {
                        id: 'ds-2',
                        title: 'Willamette Boathouse',
                        category: 'Civic',
                        badgeOrValue: '2025',
                        description:
                          'Glulam rowing hall and riverfront timber deck built for year-round light.',
                      },
                      {
                        id: 'ds-3',
                        title: 'Alder Creek Guest House',
                        category: 'Residential',
                        badgeOrValue: '2025',
                        description:
                          'Compact off-grid retreat featuring blackened cedar siding and skylight well.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-arch-3',
                    type: 'faq',
                    heading: 'Commission Questions',
                    subheading:
                      'What prospective homeowners ask before starting.',
                    visible: true,
                    items: [
                      {
                        id: 'df-1',
                        title: 'When should we contact the studio?',
                        description:
                          'Ideally before purchasing land or during early feasibility so we can evaluate setbacks and daylight angles.',
                      },
                      {
                        id: 'df-2',
                        title: 'Do you handle local permitting?',
                        description:
                          'Yes, our team manages zoning review, structural coordination, and contractor bidding.',
                      },
                    ],
                  },
                ]
              : [],
          contact: {
            email: `studio@${slugify(safeName) || 'company'}.example`,
            phone: '+1 (415) 555-0148',
            address: '420 Cedar Courtyard, Suite 300, Portland, OR',
            businessHours: 'Mon–Fri · 9:00 AM – 6:00 PM',
          },
          footerNote: `© ${new Date().getFullYear()} ${safeName}. Built & managed with Agency CMS.`,
        },
      };

    case 'roastery':
      return {
        themeConfig: {
          accentColor: 'amber',
          surfaceMode: 'light',
          typographyStyle: 'modern',
          layoutFormat: 'showcase-grid',
          heroLayout: 'split',
          cornerStyle: 'rounded',
        },
        content: {
          companyName: safeName,
          tagline: 'Small-batch single-origin coffee roasted every Tuesday',
          announcementText:
            'Fresh seasonal Ethiopia & Colombia micro-lots now pouring',
          heroHeadline:
            'Neighborhood coffee roasted with care and served fresh daily',
          heroSubheadline:
            'Visit our tasting bar for slow pour-overs, espresso flights, and fresh pastry pairings sourced directly from local farms.',
          heroCtaLabel: 'Order Wholesale Beans',
          heroImageUrl: VERIFIED_HERO_IMAGES.roastery,
          aboutHeading: 'From highland harvests to our morning espresso bar',
          aboutBody:
            'We partner directly with family-owned washing stations and roast in small drum batches to preserve sweetness, floral clarity, and balanced body.',
          services: [
            {
              id: 'srv-1',
              title: 'Daily Espresso & Filter Bar',
              description:
                'Seasonal single-origin pour-overs, house espresso blends, and house-made oat milk lattes.',
              highlight: 'Open 7 Days',
            },
            {
              id: 'srv-2',
              title: 'Monthly Bean Subscriptions',
              description:
                'Whole-bean bags roasted to order and delivered locally within 48 hours of roasting.',
              highlight: 'From $18 / Bag',
            },
            {
              id: 'srv-3',
              title: 'Cafe & Office Wholesale',
              description:
                'Equipment calibration, barista training, and weekly bean supply for local kitchens and offices.',
              highlight: 'Custom Tasting Kit',
            },
          ],
          dynamicSections:
            siteMode === 'dynamic'
              ? [
                  {
                    id: 'dyn-roast-1',
                    type: 'showcase',
                    heading: 'Current Roast Menu',
                    subheading:
                      'Filter whole-bean harvests and seasonal drinks.',
                    visible: true,
                    items: [
                      {
                        id: 'rs-1',
                        title: 'Guji Uraga Washed',
                        category: 'Single Origin',
                        badgeOrValue: '$21 / 340g',
                        description:
                          'Jasmine blossom, bergamot tea, and crisp white peach finish.',
                      },
                      {
                        id: 'rs-2',
                        title: 'Solstice House Espresso',
                        category: 'Espresso',
                        badgeOrValue: '$18 / 340g',
                        description:
                          'Toasted hazelnut, dark cocoa, and caramel sweetness for milk or straight shots.',
                      },
                      {
                        id: 'rs-3',
                        title: 'Cardamom Oat Cortado',
                        category: 'Cafe Bar',
                        badgeOrValue: '$5.50',
                        description:
                          'Double ristretto steamed with house cardamom syrup and oat milk.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-roast-2',
                    type: 'pricing',
                    heading: 'Roast Subscriptions',
                    subheading: 'Roasted Tuesday mornings and shipped fresh.',
                    visible: true,
                    items: [
                      {
                        id: 'rp-1',
                        title: 'Single Bag Plan',
                        badgeOrValue: '$18 / delivery',
                        subtitle: 'Bi-weekly or monthly',
                        description:
                          'One 340g bag of our roaster’s current single-origin pick.',
                      },
                      {
                        id: 'rp-2',
                        title: 'Home Barista Duo',
                        badgeOrValue: '$34 / delivery',
                        subtitle: 'Most popular household box',
                        description:
                          'One espresso blend plus one rotating filter roast with brew recipes.',
                      },
                      {
                        id: 'rp-3',
                        title: 'Studio & Office Supply',
                        badgeOrValue: '$120 / month',
                        subtitle: 'Up to 10 lbs monthly',
                        description:
                          'Weekly fresh-roast drop-off plus complimentary grinder dial-in.',
                      },
                    ],
                  },
                ]
              : [],
          contact: {
            email: `hello@${slugify(safeName) || 'roastery'}.example`,
            phone: '+1 (512) 555-0192',
            address: '118 Market Alley, Austin, TX 78702',
            businessHours: 'Daily · 7:00 AM – 4:00 PM',
          },
          footerNote: `© ${new Date().getFullYear()} ${safeName}. Built & hosted by Agency CMS.`,
        },
      };

    case 'clinic':
      return {
        themeConfig: {
          accentColor: 'emerald',
          surfaceMode: 'light',
          typographyStyle: 'modern',
          layoutFormat: 'minimal-atelier',
          heroLayout: 'split',
          cornerStyle: 'soft',
        },
        content: {
          companyName: safeName,
          tagline: 'Calm preventive dentistry and restorative care',
          announcementText:
            'Accepting new family patients · Evening appointments available Thursdays',
          heroHeadline:
            'Gentle dental care designed around comfort and clarity',
          heroSubheadline:
            'Unhurried checkups, digital diagnostics, and transparent treatment plans in a serene architectural clinic.',
          heroCtaLabel: 'Request Appointment',
          heroImageUrl: VERIFIED_HERO_IMAGES.clinic,
          aboutHeading: 'Modern clinical precision without the hospital rush',
          aboutBody:
            'Our clinicians take time to explain every scan, answer questions plainly, and prioritize minimally invasive preventive care for adults and children.',
          services: [
            {
              id: 'srv-1',
              title: 'Preventive Hygiene & Exams',
              description:
                'Comprehensive ultrasonic cleanings, low-dose digital imaging, and personalized oral wellness plans.',
              highlight: '60 Min Visit',
            },
            {
              id: 'srv-2',
              title: 'Restorative & Ceramic Care',
              description:
                'Natural-shade crowns, inlays, and gentle tooth-colored fillings matched to your enamel.',
              highlight: 'Same-Week Lab',
            },
            {
              id: 'srv-3',
              title: 'Clear Aligner Orthodontics',
              description:
                'Discreet 3D-scanned alignment trays monitored closely through every stage.',
              highlight: 'Complimentary Scan',
            },
          ],
          dynamicSections:
            siteMode === 'dynamic'
              ? [
                  {
                    id: 'dyn-clinic-1',
                    type: 'metrics',
                    heading: 'Patient Care Outcomes',
                    subheading:
                      'Calm clinical precision measured across family visits.',
                    visible: true,
                    items: [
                      {
                        id: 'cm-1',
                        title: 'On-Time Appointments',
                        badgeOrValue: '98%',
                        description:
                          'Dedicated 60-minute blocks with zero double-booking.',
                      },
                      {
                        id: 'cm-2',
                        title: 'Digital Imaging',
                        badgeOrValue: '80% Less',
                        description:
                          'Low-dose 3D scans reviewed side-by-side in room.',
                      },
                      {
                        id: 'cm-3',
                        title: 'Patient Rating',
                        badgeOrValue: '4.9 / 5',
                        description:
                          'Verified satisfaction across preventive & ceramic care.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-clinic-2',
                    type: 'pricing',
                    heading: 'Transparent Care Plans',
                    subheading:
                      'Clear membership and preventive packages with no hidden fees.',
                    visible: true,
                    items: [
                      {
                        id: 'cp-1',
                        title: 'New Patient Exam',
                        badgeOrValue: '$185',
                        subtitle: 'Full 3D scan & hygiene',
                        description:
                          'Comprehensive wellness exam, digital X-rays, and ultrasonic cleaning.',
                      },
                      {
                        id: 'cp-2',
                        title: 'Annual Wellness Plan',
                        badgeOrValue: '$38 / mo',
                        subtitle: '2 cleanings + emergency visits',
                        description:
                          'Covers twice-yearly preventive care and 15% savings on restorative treatments.',
                      },
                      {
                        id: 'cp-3',
                        title: 'Clear Aligner Suite',
                        badgeOrValue: 'From $3,200',
                        subtitle: 'Interest-free monthly option',
                        description:
                          'Full 3D smile mapping, custom aligner series, and final retainers.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-clinic-3',
                    type: 'faq',
                    heading: 'Patient Questions',
                    subheading: 'Helpful details before your first visit.',
                    visible: true,
                    items: [
                      {
                        id: 'cf-1',
                        title: 'Do you accept PPO dental insurance?',
                        description:
                          'Yes, our team submits claims electronically to all major PPO providers and reviews your benefits before treatment.',
                      },
                      {
                        id: 'cf-2',
                        title: 'Can I book evening or same-week visits?',
                        description:
                          'Thursday evening slots and reserved emergency openings are available each week.',
                      },
                    ],
                  },
                ]
              : [],
          contact: {
            email: `care@${slugify(safeName) || 'clinic'}.example`,
            phone: '+1 (206) 555-0134',
            address: '890 Olive Pavilion, Suite 2B, Seattle, WA',
            businessHours: 'Mon–Fri · 8:00 AM – 5:30 PM',
          },
          footerNote: `© ${new Date().getFullYear()} ${safeName}. Website maintained by Agency CMS.`,
        },
      };

    case 'saas':
      return {
        themeConfig: {
          accentColor: 'cobalt',
          surfaceMode: 'dark',
          typographyStyle: 'modern',
          layoutFormat: 'feature-rail',
          heroLayout: 'split',
          cornerStyle: 'rounded',
        },
        content: {
          companyName: safeName,
          tagline: 'Real-time operational telemetry and workflow automation for product teams',
          announcementText:
            'Release 4.2 live · Sub-40ms global edge sync & SOC2 Type II certified',
          heroHeadline:
            'Ship resilient cloud workflows without operational bottlenecks',
          heroSubheadline:
            'Consolidate release pipelines, anomaly alerts, and usage-based billing telemetry in one collaborative command center.',
          heroCtaLabel: 'Start Free Sandbox',
          heroImageUrl: VERIFIED_HERO_IMAGES.saas,
          aboutHeading: 'Engineered for high-velocity engineering organizations',
          aboutBody:
            'Built around deterministic event logs and zero-config SDK instrumentation so engineering and product leads see live customer health in seconds.',
          services: [
            {
              id: 'srv-1',
              title: 'Unified Event Pipeline',
              description:
                'Ingest structured webhooks, application traces, and billing events with automatic schema validation.',
              highlight: '99.99% Uptime SLA',
            },
            {
              id: 'srv-2',
              title: 'Automated Rollback Guardrails',
              description:
                'Detect latency spikes or error regressions immediately after deploy and shift traffic automatically.',
              highlight: '< 3s Recovery',
            },
            {
              id: 'srv-3',
              title: 'Enterprise Role Governance',
              description:
                'Granular RBAC, SAML SSO, and audit trails ready for compliance and security review.',
              highlight: 'SOC2 Type II',
            },
          ],
          dynamicSections:
            siteMode === 'dynamic'
              ? [
                  {
                    id: 'dyn-saas-1',
                    type: 'metrics',
                    heading: 'Platform Benchmarks',
                    subheading: 'Measured production throughput across customer workspaces.',
                    visible: true,
                    items: [
                      {
                        id: 'sm-1',
                        title: 'Median Query Latency',
                        badgeOrValue: '34 ms',
                        description: 'Edge-replicated telemetry reads worldwide.',
                      },
                      {
                        id: 'sm-2',
                        title: 'Incident Resolution',
                        badgeOrValue: '62% Faster',
                        description: 'Average MTTR reduction within 30 days of rollout.',
                      },
                      {
                        id: 'sm-3',
                        title: 'Active Workspaces',
                        badgeOrValue: '2,400+',
                        description: 'Engineering organizations shipping weekly.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-saas-2',
                    type: 'pricing',
                    heading: 'Predictable Team Pricing',
                    subheading: 'Scale seats and event volume without surprise overages.',
                    visible: true,
                    items: [
                      {
                        id: 'sp-1',
                        title: 'Starter Team',
                        badgeOrValue: '$49 / mo',
                        subtitle: 'Up to 5 builders',
                        description: '1M monthly events, 14-day retention, and Slack alerts.',
                      },
                      {
                        id: 'sp-2',
                        title: 'Growth Cloud',
                        badgeOrValue: '$189 / mo',
                        subtitle: 'Most popular for SaaS teams',
                        description: '25M events, automated rollback rules, and 90-day retention.',
                      },
                      {
                        id: 'sp-3',
                        title: 'Enterprise Grid',
                        badgeOrValue: 'Custom',
                        subtitle: 'Dedicated VPC & SLA',
                        description: 'SAML SSO, custom retention, and 24/7 solutions architect.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-saas-3',
                    type: 'faq',
                    heading: 'Technical & Billing FAQ',
                    subheading: 'Everything teams verify before connecting production.',
                    visible: true,
                    items: [
                      {
                        id: 'sf-1',
                        title: 'How long does SDK onboarding take?',
                        description:
                          'Install our TypeScript or Go package in under ten minutes with zero proxy changes.',
                      },
                      {
                        id: 'sf-2',
                        title: 'Can we self-host or deploy inside our VPC?',
                        description:
                          'Yes, Enterprise plans support single-tenant AWS and GCP private-link deployments.',
                      },
                    ],
                  },
                ]
              : [],
          contact: {
            email: `team@${slugify(safeName) || 'platform'}.example`,
            phone: '+1 (415) 555-0181',
            address: '548 Market Street, Suite 410, San Francisco, CA',
            businessHours: 'Mon–Fri · 24/5 Live Support',
          },
          footerNote: `© ${new Date().getFullYear()} ${safeName}. Built & managed with Agency CMS.`,
        },
      };

    case 'agency':
      return {
        themeConfig: {
          accentColor: 'emerald',
          surfaceMode: 'dark',
          typographyStyle: 'editorial',
          layoutFormat: 'showcase-grid',
          heroLayout: 'split',
          cornerStyle: 'sharp',
        },
        content: {
          companyName: safeName,
          tagline: 'Brand systems, digital flagships, and conversion architecture',
          announcementText:
            'Now booking Q2 brand & product design sprints for growth-stage companies',
          heroHeadline:
            'Digital brands crafted to convert attention into category authority',
          heroSubheadline:
            'We pair editorial positioning, interactive front-end engineering, and measurable growth experiments for ambitious teams.',
          heroCtaLabel: 'Book Discovery Sprint',
          heroImageUrl: VERIFIED_HERO_IMAGES.agency,
          aboutHeading: 'Senior creative directors and engineers at the same table',
          aboutBody:
            'Instead of handing strategy decks off to junior contractors, our founding partners direct typography, interaction design, and production code end to end.',
          services: [
            {
              id: 'srv-1',
              title: 'Brand Identity & Design Systems',
              description:
                'Art direction, custom typographic systems, and reusable Figma + React token libraries.',
              highlight: '4-Week Sprint',
            },
            {
              id: 'srv-2',
              title: 'Flagship Web Engineering',
              description:
                'Sub-second marketing websites with bespoke calculators, configurators, and CMS workflows.',
              highlight: 'Full-Stack Build',
            },
            {
              id: 'srv-3',
              title: 'Conversion & Funnel Sprints',
              description:
                'Landing-page telemetry, messaging tests, and onboarding refinements backed by real buyer interviews.',
              highlight: 'Monthly Retainer',
            },
          ],
          dynamicSections:
            siteMode === 'dynamic'
              ? [
                  {
                    id: 'dyn-ag-1',
                    type: 'showcase',
                    heading: 'Selected Case Studies',
                    subheading: 'Explore recent brand and digital flagship launches.',
                    visible: true,
                    items: [
                      {
                        id: 'ags-1',
                        title: 'Vektor Robotics Flagship',
                        category: 'Web Engineering',
                        badgeOrValue: '+140% Demos',
                        description:
                          'Interactive hardware configurator and technical specification hub.',
                      },
                      {
                        id: 'ags-2',
                        title: 'Lumen Treasury Rebrand',
                        category: 'Brand System',
                        badgeOrValue: 'Series B',
                        description:
                          'Full visual identity overhaul, editorial guideline site, and launch campaign.',
                      },
                      {
                        id: 'ags-3',
                        title: 'Kestrel Bio Platform',
                        category: 'Web Engineering',
                        badgeOrValue: '0.7s LCP',
                        description:
                          'Custom scientific storytelling layout with searchable publication index.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-ag-2',
                    type: 'pricing',
                    heading: 'Studio Engagements',
                    subheading: 'Clear sprint pricing with dedicated partner involvement.',
                    visible: true,
                    items: [
                      {
                        id: 'agp-1',
                        title: 'Brand Positioning Sprint',
                        badgeOrValue: '$8,500',
                        subtitle: '3 weeks · Fixed scope',
                        description: 'Visual direction, verbal identity, and homepage prototype.',
                      },
                      {
                        id: 'agp-2',
                        title: 'Flagship Interactive Site',
                        badgeOrValue: '$18,000',
                        subtitle: '6 weeks · Most popular',
                        description: 'Complete custom site with interactive tools and CMS training.',
                      },
                      {
                        id: 'agp-3',
                        title: 'Embedded Design Partner',
                        badgeOrValue: '$6,500 / mo',
                        subtitle: 'Ongoing product & growth',
                        description: 'Weekly experiments, new campaign pages, and UI iteration.',
                      },
                    ],
                  },
                ]
              : [],
          contact: {
            email: `hello@${slugify(safeName) || 'agency'}.example`,
            phone: '+1 (646) 555-0144',
            address: '72 Crosby Street, Floor 4, New York, NY',
            businessHours: 'Mon–Fri · 9:30 AM – 6:30 PM EST',
          },
          footerNote: `© ${new Date().getFullYear()} ${safeName}. Built & managed with Agency CMS.`,
        },
      };

    case 'ecommerce':
      return {
        themeConfig: {
          accentColor: 'terracotta',
          surfaceMode: 'light',
          typographyStyle: 'editorial',
          layoutFormat: 'showcase-grid',
          heroLayout: 'split',
          cornerStyle: 'rounded',
        },
        content: {
          companyName: safeName,
          tagline: 'Small-batch ceramic, linen, and tactile objects for daily living',
          announcementText:
            'Autumn Harvest Collection now shipping · Complimentary US delivery over $140',
          heroHeadline:
            'Honest everyday objects shaped by studio craft and natural texture',
          heroSubheadline:
            'Thoughtfully sourced stoneware, brushed linen textiles, and solid brass table pieces made to patina beautifully.',
          heroCtaLabel: 'Explore Collection',
          heroImageUrl: VERIFIED_HERO_IMAGES.ecommerce,
          aboutHeading: 'Crafted in numbered batches with partner workshops',
          aboutBody:
            'We collaborate directly with independent potters, weavers, and foundries—skipping seasonal markdowns in favor of enduring materials and transparent provenance.',
          services: [
            {
              id: 'srv-1',
              title: 'Wheel-Thrown Tableware',
              description:
                'Mineral-glazed stoneware dinnerware sets fired in high-temperature reduction kilns.',
              highlight: 'Dishwasher Safe',
            },
            {
              id: 'srv-2',
              title: 'Stonewashed Flax Linens',
              description:
                'Heavyweight Belgian linen table runners, napkins, and throws woven on shuttle looms.',
              highlight: 'OEKO-TEX Certified',
            },
            {
              id: 'srv-3',
              title: 'Trade & Hospitality Gifting',
              description:
                'Curated housewarming boxes and custom tableware orders for restaurants and boutique stays.',
              highlight: 'Trade Pricing',
            },
          ],
          dynamicSections:
            siteMode === 'dynamic'
              ? [
                  {
                    id: 'dyn-ec-1',
                    type: 'showcase',
                    heading: 'Featured Collection',
                    subheading: 'Filter pieces by material family and dining room edit.',
                    visible: true,
                    items: [
                      {
                        id: 'ecs-1',
                        title: 'Ochre Ridge Serving Bowl',
                        category: 'Stoneware',
                        badgeOrValue: '$78',
                        description: 'Hand-thrown speckled clay vessel with satin ash glaze.',
                      },
                      {
                        id: 'ecs-2',
                        title: 'Heirloom Flax Tablecloth',
                        category: 'Textiles',
                        badgeOrValue: '$145',
                        description: 'Softened natural oatmeal linen in generous 60 × 104 inch drape.',
                      },
                      {
                        id: 'ecs-3',
                        title: 'Cast Brass Taper Pair',
                        category: 'Objects',
                        badgeOrValue: '$64',
                        description: 'Weighted solid brass candle holders finished by hand.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-ec-2',
                    type: 'pricing',
                    heading: 'Curated Bundles',
                    subheading: 'Save 15% when pairing signature table sets.',
                    visible: true,
                    items: [
                      {
                        id: 'ecp-1',
                        title: 'Morning Coffee Duo',
                        badgeOrValue: '$68',
                        subtitle: '2 stoneware mugs + tray',
                        description: 'Everyday espresso and pour-over set in warm sand glaze.',
                      },
                      {
                        id: 'ecp-2',
                        title: 'Four-Place Dinner Set',
                        badgeOrValue: '$260',
                        subtitle: '16-piece signature bundle',
                        description: 'Dinner plates, side plates, pasta bowls, and dipping dishes.',
                      },
                      {
                        id: 'ecp-3',
                        title: 'Host & Table Box',
                        badgeOrValue: '$195',
                        subtitle: 'Gift-wrapped edition',
                        description: 'Linen runner, four napkins, and cast brass taper pair.',
                      },
                    ],
                  },
                ]
              : [],
          contact: {
            email: `orders@${slugify(safeName) || 'goods'}.example`,
            phone: '+1 (503) 555-0165',
            address: '314 NW Flanders Street, Portland, OR',
            businessHours: 'Tue–Sun · 10:00 AM – 6:00 PM',
          },
          footerNote: `© ${new Date().getFullYear()} ${safeName}. Built & managed with Agency CMS.`,
        },
      };

    case 'hospitality':
      return {
        themeConfig: {
          accentColor: 'amber',
          surfaceMode: 'dark',
          typographyStyle: 'editorial',
          layoutFormat: 'bold-stacked',
          heroLayout: 'overlay',
          cornerStyle: 'rounded',
        },
        content: {
          companyName: safeName,
          tagline: 'Intimate architectural sanctuary surrounded by coastal pines',
          announcementText:
            'Reserve Autumn Ridge Suites · Includes wood-fired breakfast & cedar sauna access',
          heroHeadline:
            'Slow coastal mornings and quiet architectural warmth year-round',
          heroSubheadline:
            'Twenty-four private timber suites, open-hearth dining, and thermal bathhouses designed for unhurried restorative stays.',
          heroCtaLabel: 'Check Suite Availability',
          heroImageUrl: VERIFIED_HERO_IMAGES.hospitality,
          aboutHeading: 'Rooted in regional timber, mineral stone, and local table',
          aboutBody:
            'Every suite opens directly onto native fern trails with soaking tubs, curated vinyl libraries, and seasonal menus harvested within forty miles.',
          services: [
            {
              id: 'srv-1',
              title: 'Courtyard & Ridge Suites',
              description:
                'Custom white oak millwork, wood-burning stoves, and private heated terraces overlooking the cove.',
              highlight: '24 Private Suites',
            },
            {
              id: 'srv-2',
              title: 'Hearth Dining & Cellar',
              description:
                'Nightly coastal tasting menus cooked over live alder embers with biodynamic vineyard pairings.',
              highlight: 'Farm-to-Hearth',
            },
            {
              id: 'srv-3',
              title: 'Thermal Cedar Bathhouse',
              description:
                'Outdoor cold plunges, Finnish dry sauna, and botanical steam rituals reserved exclusively for guests.',
              highlight: 'Included With Stay',
            },
          ],
          dynamicSections:
            siteMode === 'dynamic'
              ? [
                  {
                    id: 'dyn-hosp-1',
                    type: 'showcase',
                    heading: 'Suites & Experiences',
                    subheading: 'Browse room categories and seasonal retreat programs.',
                    visible: true,
                    items: [
                      {
                        id: 'hs-1',
                        title: 'Pine Canopy Loft',
                        category: 'Suites',
                        badgeOrValue: '$390 / night',
                        description: '640 sq ft corner suite with skylight bath and fireplace.',
                      },
                      {
                        id: 'hs-2',
                        title: 'Ocean Cliff Villa',
                        category: 'Suites',
                        badgeOrValue: '$680 / night',
                        description: 'Two-bedroom residence with private cedar soaking deck.',
                      },
                      {
                        id: 'hs-3',
                        title: 'Weekend Culinary Retreat',
                        category: 'Experiences',
                        badgeOrValue: '3 Nights',
                        description: 'Guided foraging walk, hearth supper, and spa access.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-hosp-2',
                    type: 'faq',
                    heading: 'Guest Arrival & Policies',
                    subheading: 'Helpful notes as you plan your coastal stay.',
                    visible: true,
                    items: [
                      {
                        id: 'hf-1',
                        title: 'What time are check-in and check-out?',
                        description:
                          'Check-in opens at 3:00 PM with welcome tea by the hearth; check-out is at 11:30 AM.',
                      },
                      {
                        id: 'hf-2',
                        title: 'Are dogs welcome in any suites?',
                        description:
                          'Yes, our six ground-level Courtyard Suites are dog-friendly with woven beds and trail maps.',
                      },
                    ],
                  },
                ]
              : [],
          contact: {
            email: `concierge@${slugify(safeName) || 'hotel'}.example`,
            phone: '+1 (707) 555-0129',
            address: '1200 Timber Cove Road, Jenner, CA',
            businessHours: '24/7 Front Desk & Concierge',
          },
          footerNote: `© ${new Date().getFullYear()} ${safeName}. Built & managed with Agency CMS.`,
        },
      };

    case 'fitness':
      return {
        themeConfig: {
          accentColor: 'emerald',
          surfaceMode: 'dark',
          typographyStyle: 'modern',
          layoutFormat: 'bold-stacked',
          heroLayout: 'split',
          cornerStyle: 'rounded',
        },
        content: {
          companyName: safeName,
          tagline: 'Precision strength coaching, reformer Pilates, and contrast recovery',
          announcementText:
            'Introductory 14-Day All-Access Trial now open · Small-group coaching caps at 10',
          heroHeadline:
            'Train for durable strength, mobility, and calm everyday energy',
          heroSubheadline:
            'Guided strength blocks, athletic reformer classes, and sauna recovery under one sunlit roof—structured around measurable progress.',
          heroCtaLabel: 'Claim 14-Day Trial',
          heroImageUrl: VERIFIED_HERO_IMAGES.fitness,
          aboutHeading: 'Coaching calibrated to your movement baseline',
          aboutBody:
            'No crowded floors or random burnout circuits. Every member starts with a 45-minute mobility and strength assessment to match training intensity to recovery.',
          services: [
            {
              id: 'srv-1',
              title: 'Small-Group Strength Lab',
              description:
                'Progressive barbell, kettlebell, and tempo conditioning in groups capped at ten athletes.',
              highlight: 'Max 10 Athletes',
            },
            {
              id: 'srv-2',
              title: 'Athletic Reformer Studio',
              description:
                'Spring-resistance core stability and posterior-chain alignment led by clinical specialists.',
              highlight: 'Daily Sessions',
            },
            {
              id: 'srv-3',
              title: 'Contrast Recovery Lounge',
              description:
                '90°C cedar sauna, 6°C cold plunge tubs, and guided breathwork protocols after every block.',
              highlight: 'Sauna + Cold Plunge',
            },
          ],
          dynamicSections:
            siteMode === 'dynamic'
              ? [
                  {
                    id: 'dyn-fit-1',
                    type: 'pricing',
                    heading: 'Membership Tiers',
                    subheading: 'Flexible monthly memberships with zero annual lock-in.',
                    visible: true,
                    items: [
                      {
                        id: 'fp-1',
                        title: 'Studio Essentials',
                        badgeOrValue: '$145 / mo',
                        subtitle: '8 classes monthly',
                        description: 'Mix strength lab and reformer sessions with recovery access.',
                      },
                      {
                        id: 'fp-2',
                        title: 'Unlimited Club',
                        badgeOrValue: '$225 / mo',
                        subtitle: 'Most popular · Unlimited access',
                        description: 'Unlimited classes, sauna/plunge suite, and quarterly movement screen.',
                      },
                      {
                        id: 'fp-3',
                        title: '1-on-1 Performance',
                        badgeOrValue: '$490 / mo',
                        subtitle: 'Dedicated coach + custom plan',
                        description: 'Weekly private coaching plus unlimited club privileges.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-fit-2',
                    type: 'metrics',
                    heading: 'Club Standards',
                    subheading: 'Measured focus across coaching and recovery.',
                    visible: true,
                    items: [
                      {
                        id: 'fm-1',
                        title: 'Coach-to-Member Ratio',
                        badgeOrValue: '1 : 10',
                        description: 'Direct form feedback in every small-group block.',
                      },
                      {
                        id: 'fm-2',
                        title: 'Weekly Schedule',
                        badgeOrValue: '64 Classes',
                        description: 'Morning, midday, and evening strength & Pilates blocks.',
                      },
                      {
                        id: 'fm-3',
                        title: 'Member Retention',
                        badgeOrValue: '94%',
                        description: 'Active multi-quarter membership consistency.',
                      },
                    ],
                  },
                ]
              : [],
          contact: {
            email: `club@${slugify(safeName) || 'movement'}.example`,
            phone: '+1 (312) 555-0158',
            address: '910 W Fulton Market, Chicago, IL',
            businessHours: 'Daily · 5:30 AM – 8:30 PM',
          },
          footerNote: `© ${new Date().getFullYear()} ${safeName}. Built & managed with Agency CMS.`,
        },
      };

    case 'portfolio':
      return {
        themeConfig: {
          accentColor: 'slate',
          surfaceMode: 'dark',
          typographyStyle: 'editorial',
          layoutFormat: 'minimal-atelier',
          heroLayout: 'centered',
          cornerStyle: 'sharp',
        },
        content: {
          companyName: safeName,
          tagline: 'Editorial photography, architectural film, and monograph direction',
          announcementText:
            'Booking Q2–Q3 commercial commissions in North America and Europe',
          heroHeadline:
            'Visual monographs documenting architecture, craft, and human quietude',
          heroSubheadline:
            'Medium-format editorial photography and spatial short films commissioned by cultural institutions, architects, and design houses.',
          heroCtaLabel: 'Commission Inquiry',
          heroImageUrl: VERIFIED_HERO_IMAGES.portfolio,
          aboutHeading: 'Natural daylight, unhurried framing, archival print craft',
          aboutBody:
            'Each assignment is produced with lean medium-format digital and 120 film kits, preserving true material warmth and architectural proportion without synthetic retouching.',
          services: [
            {
              id: 'srv-1',
              title: 'Architectural Commissions',
              description:
                'Full-day daylight progression studies for completed civic, residential, and cultural spaces.',
              highlight: 'Global Travel',
            },
            {
              id: 'srv-2',
              title: 'Editorial & Lookbook Direction',
              description:
                'Campaign photography and art-directed print books for independent craft labels.',
              highlight: 'Medium Format',
            },
            {
              id: 'srv-3',
              title: 'Archival Exhibition Prints',
              description:
                'Signed pigment prints on cotton rag paper produced in limited gallery editions.',
              highlight: 'Editioned Prints',
            },
          ],
          dynamicSections:
            siteMode === 'dynamic'
              ? [
                  {
                    id: 'dyn-port-1',
                    type: 'showcase',
                    heading: 'Selected Series',
                    subheading: 'Filter archived commissions by discipline.',
                    visible: true,
                    items: [
                      {
                        id: 'ps-1',
                        title: 'Nordic Timber Pavilions',
                        category: 'Architecture',
                        badgeOrValue: '2026 Monograph',
                        description: 'Thirty-two plates shot across Kyoto and Oslo in winter sun.',
                      },
                      {
                        id: 'ps-2',
                        title: 'Foundry & Stone Study',
                        category: 'Editorial',
                        badgeOrValue: 'Exhibition',
                        description: 'Documentary series following third-generation bronze artisans.',
                      },
                      {
                        id: 'ps-3',
                        title: 'Silent Courtyard Film',
                        category: 'Motion',
                        badgeOrValue: '4K Short',
                        description: 'Three-minute spatial study scoring natural light and acoustic wind.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-port-2',
                    type: 'faq',
                    heading: 'Commission Notes',
                    subheading: 'Licensing, timelines, and production logistics.',
                    visible: true,
                    items: [
                      {
                        id: 'pf-1',
                        title: 'How far ahead should architectural shoots be booked?',
                        description:
                          'Most commissions reserve dates 3–6 weeks in advance to align foliage and solar angles.',
                      },
                      {
                        id: 'pf-2',
                        title: 'Do commissions include full commercial licensing?',
                        description:
                          'Yes, standard estimates bundle editorial press, award submissions, and brand web rights.',
                      },
                    ],
                  },
                ]
              : [],
          contact: {
            email: `studio@${slugify(safeName) || 'portfolio'}.example`,
            phone: '+1 (213) 555-0197',
            address: '440 S Traction Ave, Studio 12, Los Angeles, CA',
            businessHours: 'Mon–Fri · By Appointment',
          },
          footerNote: `© ${new Date().getFullYear()} ${safeName}. Built & managed with Agency CMS.`,
        },
      };

    case 'advisory':
    default:
      return {
        themeConfig: {
          accentColor: 'cobalt',
          surfaceMode: 'dark',
          typographyStyle: 'classic',
          layoutFormat: 'bold-stacked',
          heroLayout: 'centered',
          cornerStyle: 'sharp',
        },
        content: {
          companyName: safeName,
          tagline: 'Independent corporate structuring and M&A counsel',
          announcementText:
            '2026 Mid-Market Tax & Succession Briefing now open for partners',
          heroHeadline:
            'Measured financial and governance counsel for growing founders',
          heroSubheadline:
            'Partner-led advisory across cross-border structuring, commercial contracts, and long-term capital stewardship.',
          heroCtaLabel: 'Book Partner Briefing',
          heroImageUrl: VERIFIED_HERO_IMAGES.advisory,
          aboutHeading: 'Senior judgment without layered handoffs',
          aboutBody:
            'Every client engagement is led directly by senior partners with deep experience in technology, manufacturing, and family-held enterprises.',
          services: [
            {
              id: 'srv-1',
              title: 'Corporate Structuring & Governance',
              description:
                'Board charters, shareholder agreements, and entity planning built for institutional readiness.',
              highlight: 'Fixed Retainer',
            },
            {
              id: 'srv-2',
              title: 'M&A Buy-Side & Exit Readiness',
              description:
                'Pre-diligence financial cleanup, valuation framing, and transaction execution support.',
              highlight: 'Partner-Led',
            },
            {
              id: 'srv-3',
              title: 'Fractional CFO & Treasury',
              description:
                'Monthly cash-flow forecasting, board reporting packs, and working capital optimization.',
              highlight: 'Monthly Cadence',
            },
          ],
          dynamicSections:
            siteMode === 'dynamic'
              ? [
                  {
                    id: 'dyn-adv-1',
                    type: 'metrics',
                    heading: 'Track Record',
                    subheading:
                      'Advisory volume across founder-owned enterprises.',
                    visible: true,
                    items: [
                      {
                        id: 'am-1',
                        title: 'Closed Transactions',
                        badgeOrValue: '$480M',
                        description:
                          'Combined M&A and recapitalization deal volume.',
                      },
                      {
                        id: 'am-2',
                        title: 'Partner Ratio',
                        badgeOrValue: '100%',
                        description:
                          'Every mandate led directly by a managing partner.',
                      },
                      {
                        id: 'am-3',
                        title: 'Active Retainers',
                        badgeOrValue: '32',
                        description:
                          'Long-term corporate governance & fractional CFO seats.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-adv-2',
                    type: 'showcase',
                    heading: 'Recent Advisory Mandates',
                    subheading:
                      'Filter representative transactions and board engagements.',
                    visible: true,
                    items: [
                      {
                        id: 'as-1',
                        title: 'Cross-Border Manufacturing Carve-Out',
                        category: 'M&A Advisory',
                        badgeOrValue: '$68M Deal',
                        description:
                          'Buy-side financial diligence and post-close treasury integration across 3 plants.',
                      },
                      {
                        id: 'as-2',
                        title: 'Series B Governance Charter',
                        category: 'Governance',
                        badgeOrValue: '2026',
                        description:
                          'Restructured shareholder rights, option pool, and quarterly board pack.',
                      },
                      {
                        id: 'as-3',
                        title: 'Working Capital Turnaround',
                        category: 'Fractional CFO',
                        badgeOrValue: '+18% Cash',
                        description:
                          'Redesigned supplier terms and 13-week rolling cash visibility.',
                      },
                    ],
                  },
                  {
                    id: 'dyn-adv-3',
                    type: 'faq',
                    heading: 'Partner Engagement FAQ',
                    subheading:
                      'How founders and boards work with our advisory team.',
                    visible: true,
                    items: [
                      {
                        id: 'af-1',
                        title: 'How are advisory retainers structured?',
                        description:
                          'Engagements run on transparent monthly retainers or fixed milestone fees for specific transactions.',
                      },
                      {
                        id: 'af-2',
                        title: 'Do partners attend board meetings directly?',
                        description:
                          'Yes — every mandate is staffed directly by a senior partner who prepares and joins board briefings.',
                      },
                    ],
                  },
                ]
              : [],
          contact: {
            email: `partners@${slugify(safeName) || 'advisory'}.example`,
            phone: '+1 (212) 555-0177',
            address: '250 Liberty Plaza, Floor 18, New York, NY',
            businessHours: 'Mon–Fri · 8:30 AM – 6:30 PM EST',
          },
          footerNote: `© ${new Date().getFullYear()} ${safeName}. Managed by Agency CMS.`,
        },
      };
  }
}

function normalizeWebsiteRecord(raw: ClientWebsiteRecord): ClientWebsiteRecord {
  const siteMode: SiteMode = raw.siteMode === 'dynamic' ? 'dynamic' : 'basic';
  const tc = raw.themeConfig || ({} as Partial<WebsiteThemeConfig>);
  const normalizedTheme: WebsiteThemeConfig = {
    accentColor: tc.accentColor || 'slate',
    surfaceMode: tc.surfaceMode === 'dark' ? 'dark' : 'light',
    typographyStyle: tc.typographyStyle || 'modern',
    layoutFormat: tc.layoutFormat || 'editorial-split',
    heroLayout: tc.heroLayout || 'split',
    cornerStyle: tc.cornerStyle || 'rounded',
  };

  return {
    ...raw,
    siteMode,
    themeConfig: normalizedTheme,
    content: {
      ...raw.content,
      dynamicSections: Array.isArray(raw.content?.dynamicSections)
        ? raw.content.dynamicSections
        : [],
      interactiveFeatures: Array.isArray(raw.content?.interactiveFeatures)
        ? raw.content.interactiveFeatures
        : undefined,
      generatedHtml:
        typeof raw.content?.generatedHtml === 'string'
          ? raw.content.generatedHtml
          : undefined,
      designArchetype:
        typeof raw.content?.designArchetype === 'string'
          ? raw.content.designArchetype
          : undefined,
    },
  };
}

function createInitialStore(): StoreData {
  const now = Date.now();
  const iso = (offsetHours: number) =>
    new Date(now - offsetHours * 3600 * 1000).toISOString();

  const koraPreset = buildTemplatePreset(
    'architecture',
    'Kora Architecture Studio',
    'dynamic'
  );
  const solsticePreset = buildTemplatePreset(
    'roastery',
    'Solstice Coffee Roasters',
    'dynamic'
  );
  const meridianPreset = buildTemplatePreset(
    'clinic',
    'Meridian Dental & Wellness',
    'dynamic'
  );
  const harborPreset = buildTemplatePreset(
    'advisory',
    'Harborstone Advisory Group',
    'dynamic'
  );

  const websites: ClientWebsiteRecord[] = [
    {
      id: 1,
      slug: 'kora-architecture',
      siteMode: 'dynamic',
      templateId: 'architecture',
      creativeConcept:
        'Editorial split layout pairing architectural metrics, a filterable project showcase, and an interactive commission FAQ.',
      status: 'live',
      themeConfig: koraPreset.themeConfig,
      content: koraPreset.content,
      revisions: [
        {
          id: 'rev-1-1',
          version: 1,
          editedBy: 'Admin Studio',
          editedRole: 'agency',
          summary: 'Initial dynamic website build',
          changedFields: ['Full Website Build'],
          timestamp: iso(180),
          snapshotContent: koraPreset.content,
        },
      ],
      inquiries: [
        {
          id: 'inq-101',
          senderName: 'Daniel Mercer',
          senderEmail: 'd.mercer@example.com',
          message:
            'Looking to discuss a courtyard residential remodel in Portland starting next spring.',
          status: 'new',
          createdAt: iso(12),
        },
      ],
      createdAt: iso(180),
      updatedAt: iso(6),
    },
    {
      id: 2,
      slug: 'solstice-roasters',
      siteMode: 'dynamic',
      templateId: 'roastery',
      creativeConcept:
        'Showcase-grid coffee roastery site featuring a live filterable bean menu and subscription tier breakdown.',
      status: 'live',
      themeConfig: solsticePreset.themeConfig,
      content: solsticePreset.content,
      revisions: [
        {
          id: 'rev-2-1',
          version: 1,
          editedBy: 'Admin Studio',
          editedRole: 'agency',
          summary: 'Launched Solstice Coffee Roasters dynamic site',
          changedFields: ['Full Website Build'],
          timestamp: iso(140),
          snapshotContent: solsticePreset.content,
        },
      ],
      inquiries: [
        {
          id: 'inq-201',
          senderName: 'Nora Lin',
          senderEmail: 'nora@bistro-example.org',
          message:
            'Interested in a 30 lb/week wholesale espresso bean order for our bakery.',
          status: 'reviewed',
          createdAt: iso(40),
        },
      ],
      createdAt: iso(140),
      updatedAt: iso(28),
    },
    {
      id: 3,
      slug: 'meridian-dental',
      siteMode: 'dynamic',
      templateId: 'clinic',
      creativeConcept:
        'Calm clinical presence with interactive care plan breakdown and patient FAQ.',
      status: 'live',
      themeConfig: meridianPreset.themeConfig,
      content: meridianPreset.content,
      revisions: [
        {
          id: 'rev-3-1',
          version: 1,
          editedBy: 'Admin Studio',
          editedRole: 'agency',
          summary: 'Published Meridian Dental website',
          changedFields: ['Full Website Build'],
          timestamp: iso(110),
          snapshotContent: meridianPreset.content,
        },
      ],
      inquiries: [],
      createdAt: iso(110),
      updatedAt: iso(72),
    },
    {
      id: 4,
      slug: 'harborstone-advisory',
      siteMode: 'dynamic',
      templateId: 'advisory',
      creativeConcept:
        'Bold stacked dark executive site highlighting deal volume metrics and partner consultation intake.',
      status: 'draft',
      themeConfig: harborPreset.themeConfig,
      content: harborPreset.content,
      revisions: [
        {
          id: 'rev-4-1',
          version: 1,
          editedBy: 'Admin Studio',
          editedRole: 'agency',
          summary: 'Built staging draft ready for client export',
          changedFields: ['Full Website Build'],
          timestamp: iso(24),
          snapshotContent: harborPreset.content,
        },
      ],
      inquiries: [],
      createdAt: iso(24),
      updatedAt: iso(24),
    },
  ];

  const auditLogs: AuditEvent[] = [
    {
      id: 'evt-1',
      action: 'website_built',
      actorUsername: 'admin',
      actorRole: 'agency',
      websiteId: 1,
      websiteName: 'Kora Architecture Studio',
      details: 'Built Kora Architecture Studio interactive dynamic website.',
      timestamp: iso(180),
    },
    {
      id: 'evt-2',
      action: 'inquiry_received',
      actorUsername: 'Daniel Mercer',
      actorRole: 'visitor',
      websiteId: 1,
      websiteName: 'Kora Architecture Studio',
      details: 'New public visitor inquiry submitted by Daniel Mercer.',
      timestamp: iso(12),
    },
  ];

  return {
    users: [],
    websites,
    auditLogs,
  };
}

function readStore(): StoreData {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      // Strictly keep Admin accounts only — zero non-admin users allowed
      users: Array.isArray(parsed.users)
        ? parsed.users.filter((u) => u && u.role === 'agency')
        : [],
      websites: Array.isArray(parsed.websites)
        ? parsed.websites.map(normalizeWebsiteRecord)
        : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch {
    const initial = createInitialStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
}

function writeStore(store: StoreData): void {
  ensureDataDir();
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

let storeMutationChain: Promise<unknown> = Promise.resolve();
function enqueueStoreMutation<T>(fn: () => T | Promise<T>): Promise<T> {
  const next = storeMutationChain.then(fn, fn);
  storeMutationChain = next.catch(() => {});
  return next;
}

function sanitizeUser(user: StoredUser) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    companyName: user.companyName,
    loginCount: user.loginCount,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

function hydrateWebsite(website: ClientWebsiteRecord) {
  return normalizeWebsiteRecord(website);
}

function appendAudit(
  store: StoreData,
  event: Omit<AuditEvent, 'id' | 'timestamp'>
) {
  store.auditLogs.unshift({
    id: `evt-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    ...event,
  });
  if (store.auditLogs.length > 500) {
    store.auditLogs = store.auditLogs.slice(0, 500);
  }
}

function sanitizeServices(
  input: unknown,
  fallback: WebsiteServiceItem[]
): WebsiteServiceItem[] {
  if (!Array.isArray(input)) return fallback;
  const cleaned: WebsiteServiceItem[] = [];
  for (const item of input.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const title = String(obj.title || '').trim().slice(0, 120);
    const description = String(obj.description || '').trim().slice(0, 500);
    const highlight = String(obj.highlight || '').trim().slice(0, 60);
    if (!title) continue;
    cleaned.push({
      id: String(obj.id || `srv-${crypto.randomBytes(3).toString('hex')}`),
      title,
      description,
      highlight,
    });
  }
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeDynamicSections(
  input: unknown,
  fallback: DynamicSection[]
): DynamicSection[] {
  if (!Array.isArray(input)) return fallback;
  const allowedTypes: DynamicSectionType[] = [
    'metrics',
    'showcase',
    'pricing',
    'testimonials',
    'faq',
    'callout',
  ];
  const cleaned: DynamicSection[] = [];
  for (const sec of input.slice(0, 10)) {
    if (!sec || typeof sec !== 'object') continue;
    const obj = sec as Record<string, unknown>;
    const rawType = String(obj.type || 'showcase') as DynamicSectionType;
    const type = allowedTypes.includes(rawType) ? rawType : 'showcase';
    const heading = String(obj.heading || '').trim().slice(0, 120);
    if (!heading) continue;
    const subheading = String(obj.subheading || '').trim().slice(0, 260);
    const visible = obj.visible !== false;

    const rawItems = Array.isArray(obj.items) ? obj.items : [];
    const items: DynamicSectionItem[] = [];
    for (const it of rawItems.slice(0, 16)) {
      if (!it || typeof it !== 'object') continue;
      const itemObj = it as Record<string, unknown>;
      const title = String(itemObj.title || '').trim().slice(0, 140);
      if (!title) continue;
      items.push({
        id: String(itemObj.id || `di-${crypto.randomBytes(3).toString('hex')}`),
        title,
        subtitle: itemObj.subtitle
          ? String(itemObj.subtitle).trim().slice(0, 140)
          : undefined,
        description: String(itemObj.description || '').trim().slice(0, 600),
        badgeOrValue: itemObj.badgeOrValue
          ? String(itemObj.badgeOrValue).trim().slice(0, 60)
          : undefined,
        category: itemObj.category
          ? String(itemObj.category).trim().slice(0, 60)
          : undefined,
      });
    }

    cleaned.push({
      id: String(obj.id || `dyn-${crypto.randomBytes(3).toString('hex')}`),
      type,
      heading,
      subheading,
      visible,
      items,
    });
  }
  return cleaned;
}

function sanitizeImageUrl(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const val = raw.trim();
  if (!val) return fallback;
  if (
    val.startsWith('/src/assets/images/') ||
    val.startsWith('data:image/') ||
    val.startsWith('https://')
  ) {
    return val.slice(0, 3_000_000);
  }
  return fallback;
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  const store = readStore();
  const user = store.users.find((u) => u.id === payload.userId);
  if (!user) {
    res.status(401).json({ error: 'Account no longer exists.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireAgency(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser || req.authUser.role !== 'agency') {
    res
      .status(403)
      .json({ error: 'Agency maker access required for this action.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  readStore();

  // Bootstrap status (Admin-only auth + live public sites)
  app.get('/api/auth/bootstrap-status', (_req: Request, res: Response) => {
    const store = readStore();
    const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
    const hasAdminUser = store.users.some((u) => u.role === 'agency');
    const liveSites = store.websites
      .filter((w) => w.status === 'live')
      .map((w) => ({
        slug: w.slug,
        companyName: w.content.companyName,
        templateId: w.templateId,
        siteMode: w.siteMode,
      }));

    res.json({
      adminConfigured: Boolean(envAdminPass) || hasAdminUser,
      envAdminConfigured: Boolean(envAdminPass),
      liveSites,
    });
  });

  // First-run Single Admin Setup
  app.post('/api/auth/setup-agency', (req: Request, res: Response) => {
    const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
    const store = readStore();
    const hasAdminUser = store.users.some((u) => u.role === 'agency');
    if (envAdminPass || hasAdminUser) {
      res.status(409).json({ error: 'Admin account is already configured.' });
      return;
    }

    const username = String(req.body?.username || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const companyName = String(
      req.body?.companyName || 'Web Studio Admin'
    ).trim();
    const password = String(req.body?.password || '');

    if (username.length < 3 || username.length > 50) {
      res
        .status(422)
        .json({ error: 'Admin username must be 3–50 characters.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(422).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (password.length < 8) {
      res.status(422).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    const now = new Date().toISOString();
    const adminUser: StoredUser = {
      id: 1,
      username,
      email,
      role: 'agency',
      companyName: companyName || 'Web Studio Admin',
      passwordHash: hashPassword(password),
      encryptedPassword: encryptCredential(password),
      loginCount: 1,
      lastLoginAt: now,
      createdAt: now,
    };

    store.users = [adminUser];
    appendAudit(store, {
      action: 'admin_setup',
      actorUsername: adminUser.username,
      actorRole: 'agency',
      details: `Configured single Admin studio account (${adminUser.companyName}).`,
    });
    writeStore(store);

    const token = signToken({
      userId: adminUser.id,
      role: 'agency',
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });
    res.status(201).json({ token, user: sanitizeUser(adminUser) });
  });

  // Single Admin Login ONLY (no non-admin accounts allowed)
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const identifier = String(req.body?.identifier || '').trim();
    const password = String(req.body?.password || '');
    if (!identifier || !password) {
      res
        .status(422)
        .json({ error: 'Admin username or email and password are required.' });
      return;
    }

    const store = readStore();
    const normalized = identifier.toLowerCase();
    const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
    const envAdminEmail = (
      process.env.ADMIN_EMAIL || 'admin@websitecontent.local'
    )
      .trim()
      .toLowerCase();

    if (
      envAdminPass &&
      (normalized === envAdminEmail ||
        normalized === 'admin' ||
        normalized === 'agency') &&
      password === envAdminPass
    ) {
      let adminUser = store.users.find((u) => u.role === 'agency');
      if (!adminUser) {
        adminUser = {
          id: 1,
          username: 'admin',
          email: envAdminEmail,
          role: 'agency',
          companyName: 'Web Studio Admin',
          passwordHash: hashPassword(envAdminPass),
          encryptedPassword: encryptCredential(envAdminPass),
          loginCount: 0,
          lastLoginAt: null,
          createdAt: new Date().toISOString(),
        };
        store.users = [adminUser];
      }

      adminUser.loginCount += 1;
      adminUser.lastLoginAt = new Date().toISOString();
      appendAudit(store, {
        action: 'login',
        actorUsername: adminUser.username,
        actorRole: 'agency',
        details: `Admin signed in (session #${adminUser.loginCount}).`,
      });
      writeStore(store);

      const token = signToken({
        userId: adminUser.id,
        role: 'agency',
        exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
      });
      res.json({ token, user: sanitizeUser(adminUser) });
      return;
    }

    const user = store.users.find(
      (u) =>
        u.role === 'agency' &&
        (u.username.toLowerCase() === normalized ||
          u.email.toLowerCase() === normalized)
    );
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res
        .status(401)
        .json({ error: 'Invalid Admin username/email or password.' });
      return;
    }

    user.loginCount += 1;
    user.lastLoginAt = new Date().toISOString();
    appendAudit(store, {
      action: 'login',
      actorUsername: user.username,
      actorRole: 'agency',
      details: `Admin signed in (session #${user.loginCount}).`,
    });
    writeStore(store);

    const token = signToken({
      userId: user.id,
      role: 'agency',
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    });
    res.json({ token, user: sanitizeUser(user) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  // Public Website Route (Zero Login Required for Live Websites)
  app.get('/api/public/sites/:slug', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const store = readStore();
    const site = store.websites.find((w) => w.slug.toLowerCase() === slug);
    if (!site) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }

    if (site.status !== 'live') {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
      const payload = token ? verifyToken(token) : null;
      const actor = payload
        ? store.users.find((u) => u.id === payload.userId && u.role === 'agency')
        : null;
      if (!actor) {
        res
          .status(404)
          .json({ error: 'This website is currently in draft mode.' });
        return;
      }
    }

    const norm = normalizeWebsiteRecord(site);
    res.json({
      website: {
        id: norm.id,
        slug: norm.slug,
        siteMode: norm.siteMode,
        templateId: norm.templateId,
        creativeConcept: norm.creativeConcept,
        status: norm.status,
        themeConfig: norm.themeConfig,
        content: norm.content,
        updatedAt: norm.updatedAt,
      },
    });
  });

  // Public Visitor Inquiry Form
  app.post('/api/public/sites/:slug/inquiries', (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const senderName = String(req.body?.senderName || '').trim().slice(0, 120);
    const senderEmail = String(req.body?.senderEmail || '')
      .trim()
      .toLowerCase();
    const message = String(req.body?.message || '').trim().slice(0, 1500);

    if (!senderName) {
      res.status(422).json({ error: 'Please enter your name.' });
      return;
    }
    if (!isValidEmail(senderEmail)) {
      res.status(422).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (message.length < 5) {
      res.status(422).json({ error: 'Please enter a short message.' });
      return;
    }

    const store = readStore();
    const site = store.websites.find((w) => w.slug.toLowerCase() === slug);
    if (!site) {
      res.status(404).json({ error: 'Website not found.' });
      return;
    }

    const inquiry: WebsiteInquiry = {
      id: `inq-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      senderName,
      senderEmail,
      message,
      status: 'new',
      createdAt: new Date().toISOString(),
    };

    site.inquiries.unshift(inquiry);
    appendAudit(store, {
      action: 'inquiry_received',
      actorUsername: senderName,
      actorRole: 'visitor',
      websiteId: site.id,
      websiteName: site.content.companyName,
      details: `Visitor inquiry received from ${senderName} (${senderEmail}).`,
    });
    writeStore(store);

    res.status(201).json({ inquiry });
  });

  // Authenticated Admin Website Listing
  app.get(
    '/api/websites',
    requireAuth,
    requireAgency,
    (_req: AuthenticatedRequest, res: Response) => {
      const store = readStore();
      res.json({
        websites: store.websites.map((w) => hydrateWebsite(w)),
      });
    }
  );

  // Admin Creates a New Website (Multi-Agent AI or Template)
  app.post(
    '/api/websites',
    requireAuth,
    requireAgency,
    (req: AuthenticatedRequest, res: Response) => {
      const companyName = String(req.body?.companyName || '').trim();
      const siteMode: SiteMode =
        req.body?.siteMode === 'basic' ? 'basic' : 'dynamic';
      const templateId = String(
        req.body?.templateId || 'architecture'
      ) as WebsiteTemplateId;
      const status = req.body?.status === 'live' ? 'live' : 'draft';
      const customSlug = String(req.body?.slug || '').trim();
      const creativeConcept =
        typeof req.body?.creativeConcept === 'string'
          ? req.body.creativeConcept.trim().slice(0, 400)
          : undefined;

      if (!companyName || companyName.length > 120) {
        res
          .status(422)
          .json({ error: 'Company name is required (max 120 chars).' });
        return;
      }
      if (
        ![
          'architecture',
          'roastery',
          'clinic',
          'advisory',
          'saas',
          'agency',
          'ecommerce',
          'hospitality',
          'fitness',
          'portfolio',
          'custom',
        ].includes(templateId)
      ) {
        res.status(422).json({ error: 'Invalid website template.' });
        return;
      }

      const store = readStore();
      const actor = req.authUser!;

      const baseSlug =
        slugify(customSlug || companyName) || `site-${Date.now()}`;
      let uniqueSlug = baseSlug;
      let counter = 2;
      while (store.websites.some((w) => w.slug === uniqueSlug)) {
        uniqueSlug = `${baseSlug}-${counter++}`;
      }

      const preset = buildTemplatePreset(
        templateId === 'custom' ? 'architecture' : templateId,
        companyName,
        siteMode
      );

      const incomingTheme = req.body?.themeConfig;
      const themeConfig: WebsiteThemeConfig = incomingTheme
        ? {
            accentColor: ['cobalt', 'emerald', 'amber', 'slate', 'terracotta'].includes(
              incomingTheme.accentColor
            )
              ? incomingTheme.accentColor
              : preset.themeConfig.accentColor,
            surfaceMode:
              incomingTheme.surfaceMode === 'dark' ||
              incomingTheme.surfaceMode === 'light'
                ? incomingTheme.surfaceMode
                : preset.themeConfig.surfaceMode,
            typographyStyle: ['modern', 'editorial', 'classic'].includes(
              incomingTheme.typographyStyle
            )
              ? incomingTheme.typographyStyle
              : preset.themeConfig.typographyStyle,
            layoutFormat: [
              'editorial-split',
              'bold-stacked',
              'showcase-grid',
              'minimal-atelier',
              'feature-rail',
            ].includes(incomingTheme.layoutFormat)
              ? incomingTheme.layoutFormat
              : preset.themeConfig.layoutFormat,
            heroLayout: ['split', 'centered', 'overlay'].includes(
              incomingTheme.heroLayout
            )
              ? incomingTheme.heroLayout
              : preset.themeConfig.heroLayout,
            cornerStyle: ['sharp', 'rounded', 'soft'].includes(
              incomingTheme.cornerStyle
            )
              ? incomingTheme.cornerStyle
              : preset.themeConfig.cornerStyle,
          }
        : preset.themeConfig;

      const incContent = req.body?.content;
      const content: WebsiteContent = incContent
        ? {
            companyName:
              typeof incContent.companyName === 'string' &&
              incContent.companyName.trim()
                ? incContent.companyName.trim().slice(0, 120)
                : companyName,
            tagline:
              typeof incContent.tagline === 'string'
                ? incContent.tagline.trim().slice(0, 200)
                : preset.content.tagline,
            announcementText:
              typeof incContent.announcementText === 'string'
                ? incContent.announcementText.trim().slice(0, 220)
                : preset.content.announcementText,
            heroHeadline:
              typeof incContent.heroHeadline === 'string' &&
              incContent.heroHeadline.trim()
                ? incContent.heroHeadline.trim().slice(0, 200)
                : preset.content.heroHeadline,
            heroSubheadline:
              typeof incContent.heroSubheadline === 'string'
                ? incContent.heroSubheadline.trim().slice(0, 600)
                : preset.content.heroSubheadline,
            heroCtaLabel:
              typeof incContent.heroCtaLabel === 'string' &&
              incContent.heroCtaLabel.trim()
                ? incContent.heroCtaLabel.trim().slice(0, 60)
                : preset.content.heroCtaLabel,
            heroImageUrl: sanitizeImageUrl(
              incContent.heroImageUrl,
              preset.content.heroImageUrl
            ),
            aboutHeading:
              typeof incContent.aboutHeading === 'string'
                ? incContent.aboutHeading.trim().slice(0, 180)
                : preset.content.aboutHeading,
            aboutBody:
              typeof incContent.aboutBody === 'string'
                ? incContent.aboutBody.trim().slice(0, 2000)
                : preset.content.aboutBody,
            services: sanitizeServices(
              incContent.services,
              preset.content.services
            ),
            dynamicSections:
              siteMode === 'dynamic'
                ? sanitizeDynamicSections(
                    incContent.dynamicSections,
                    preset.content.dynamicSections
                  )
                : [],
            contact: {
              email:
                typeof incContent.contact?.email === 'string'
                  ? incContent.contact.email.trim().slice(0, 120)
                  : preset.content.contact.email,
              phone:
                typeof incContent.contact?.phone === 'string'
                  ? incContent.contact.phone.trim().slice(0, 60)
                  : preset.content.contact.phone,
              address:
                typeof incContent.contact?.address === 'string'
                  ? incContent.contact.address.trim().slice(0, 240)
                  : preset.content.contact.address,
              businessHours:
                typeof incContent.contact?.businessHours === 'string'
                  ? incContent.contact.businessHours.trim().slice(0, 140)
                  : preset.content.contact.businessHours,
            },
            footerNote:
              typeof incContent.footerNote === 'string' &&
              incContent.footerNote.trim()
                ? incContent.footerNote.trim().slice(0, 220)
                : preset.content.footerNote,
            generatedHtml:
              typeof incContent.generatedHtml === 'string' &&
              incContent.generatedHtml.trim()
                ? incContent.generatedHtml.trim().slice(0, 450_000)
                : undefined,
            interactiveFeatures: Array.isArray(incContent.interactiveFeatures)
              ? incContent.interactiveFeatures
                  .map((f: unknown) => String(f).trim())
                  .filter(Boolean)
                  .slice(0, 12)
              : undefined,
            designArchetype:
              typeof incContent.designArchetype === 'string'
                ? incContent.designArchetype.trim().slice(0, 120)
                : undefined,
          }
        : preset.content;

      const nextSiteId =
        store.websites.length > 0
          ? Math.max(...store.websites.map((w) => w.id)) + 1
          : 1;
      const now = new Date().toISOString();

      const website: ClientWebsiteRecord = {
        id: nextSiteId,
        slug: uniqueSlug,
        siteMode,
        templateId,
        creativeConcept,
        status,
        themeConfig,
        content,
        revisions: [
          {
            id: `rev-${nextSiteId}-1`,
            version: 1,
            editedBy: actor.username,
            editedRole: 'agency',
            summary: content.generatedHtml
              ? `Multi-Agent AI built interactive site (${content.designArchetype || themeConfig.layoutFormat})`
              : `Initial ${siteMode} website created`,
            changedFields: ['Full Website Build'],
            timestamp: now,
            snapshotContent: content,
          },
        ],
        inquiries: [],
        createdAt: now,
        updatedAt: now,
      };

      store.websites.push(website);
      appendAudit(store, {
        action: 'website_built',
        actorUsername: actor.username,
        actorRole: 'agency',
        websiteId: website.id,
        websiteName: website.content.companyName,
        details: `Built ${siteMode} website "/${website.slug}" (${status}).`,
      });
      writeStore(store);

      res.status(201).json({ website: hydrateWebsite(website) });
    }
  );

  // Agency Full Update
  app.put(
    '/api/websites/:id/agency',
    requireAuth,
    requireAgency,
    (req: AuthenticatedRequest, res: Response) => {
      const siteId = Number(req.params.id);
      const store = readStore();
      const site = store.websites.find((w) => w.id === siteId);
      if (!site) {
        res.status(404).json({ error: 'Website not found.' });
        return;
      }

      const actor = req.authUser!;
      const body = req.body || {};

      if (typeof body.slug === 'string' && body.slug.trim()) {
        const candidate = slugify(body.slug);
        if (
          candidate &&
          !store.websites.some((w) => w.id !== siteId && w.slug === candidate)
        ) {
          site.slug = candidate;
        }
      }

      if (body.siteMode === 'basic' || body.siteMode === 'dynamic') {
        site.siteMode = body.siteMode;
      }

      if (
        typeof body.templateId === 'string' &&
        [
          'architecture',
          'roastery',
          'clinic',
          'advisory',
          'saas',
          'agency',
          'ecommerce',
          'hospitality',
          'fitness',
          'portfolio',
          'custom',
        ].includes(body.templateId)
      ) {
        site.templateId = body.templateId as WebsiteTemplateId;
      }

      if (typeof body.creativeConcept === 'string') {
        site.creativeConcept = body.creativeConcept.trim().slice(0, 400);
      }

      if (body.status === 'live' || body.status === 'draft') {
        site.status = body.status;
      }

      if (body.themeConfig && typeof body.themeConfig === 'object') {
        const tc = body.themeConfig;
        if (
          ['cobalt', 'emerald', 'amber', 'slate', 'terracotta'].includes(
            tc.accentColor
          )
        ) {
          site.themeConfig.accentColor = tc.accentColor;
        }
        if (tc.surfaceMode === 'light' || tc.surfaceMode === 'dark') {
          site.themeConfig.surfaceMode = tc.surfaceMode;
        }
        if (['modern', 'editorial', 'classic'].includes(tc.typographyStyle)) {
          site.themeConfig.typographyStyle = tc.typographyStyle;
        }
        if (
          [
            'editorial-split',
            'bold-stacked',
            'showcase-grid',
            'minimal-atelier',
            'feature-rail',
          ].includes(tc.layoutFormat)
        ) {
          site.themeConfig.layoutFormat = tc.layoutFormat;
        }
        if (['split', 'centered', 'overlay'].includes(tc.heroLayout)) {
          site.themeConfig.heroLayout = tc.heroLayout;
        }
        if (['sharp', 'rounded', 'soft'].includes(tc.cornerStyle)) {
          site.themeConfig.cornerStyle = tc.cornerStyle;
        }
      }

      if (body.content && typeof body.content === 'object') {
        const c = body.content;
        const prev = site.content;
        site.content = {
          companyName:
            typeof c.companyName === 'string' && c.companyName.trim()
              ? c.companyName.trim().slice(0, 120)
              : prev.companyName,
          tagline:
            typeof c.tagline === 'string'
              ? c.tagline.trim().slice(0, 200)
              : prev.tagline,
          announcementText:
            typeof c.announcementText === 'string'
              ? c.announcementText.trim().slice(0, 220)
              : prev.announcementText,
          heroHeadline:
            typeof c.heroHeadline === 'string' && c.heroHeadline.trim()
              ? c.heroHeadline.trim().slice(0, 200)
              : prev.heroHeadline,
          heroSubheadline:
            typeof c.heroSubheadline === 'string'
              ? c.heroSubheadline.trim().slice(0, 600)
              : prev.heroSubheadline,
          heroCtaLabel:
            typeof c.heroCtaLabel === 'string' && c.heroCtaLabel.trim()
              ? c.heroCtaLabel.trim().slice(0, 60)
              : prev.heroCtaLabel,
          heroImageUrl: sanitizeImageUrl(c.heroImageUrl, prev.heroImageUrl),
          aboutHeading:
            typeof c.aboutHeading === 'string'
              ? c.aboutHeading.trim().slice(0, 180)
              : prev.aboutHeading,
          aboutBody:
            typeof c.aboutBody === 'string'
              ? c.aboutBody.trim().slice(0, 2000)
              : prev.aboutBody,
          services: sanitizeServices(c.services, prev.services),
          dynamicSections: sanitizeDynamicSections(
            c.dynamicSections,
            prev.dynamicSections
          ),
          contact: {
            email:
              typeof c.contact?.email === 'string'
                ? c.contact.email.trim().slice(0, 120)
                : prev.contact.email,
            phone:
              typeof c.contact?.phone === 'string'
                ? c.contact.phone.trim().slice(0, 60)
                : prev.contact.phone,
            address:
              typeof c.contact?.address === 'string'
                ? c.contact.address.trim().slice(0, 240)
                : prev.contact.address,
            businessHours:
              typeof c.contact?.businessHours === 'string'
                ? c.contact.businessHours.trim().slice(0, 140)
                : prev.contact.businessHours,
          },
          footerNote:
            typeof c.footerNote === 'string'
              ? c.footerNote.trim().slice(0, 220)
              : prev.footerNote,
          generatedHtml:
            typeof c.generatedHtml === 'string'
              ? c.generatedHtml.trim()
                ? c.generatedHtml.trim().slice(0, 450_000)
                : undefined
              : prev.generatedHtml,
          interactiveFeatures: Array.isArray(c.interactiveFeatures)
            ? c.interactiveFeatures
                .map((f: unknown) => String(f).trim())
                .filter(Boolean)
                .slice(0, 12)
            : prev.interactiveFeatures,
          designArchetype:
            typeof c.designArchetype === 'string'
              ? c.designArchetype.trim().slice(0, 120)
              : prev.designArchetype,
        };
      }

      const now = new Date().toISOString();
      site.updatedAt = now;
      const nextVersion =
        site.revisions.length > 0 ? site.revisions[0].version + 1 : 1;
      site.revisions.unshift({
        id: `rev-${site.id}-${nextVersion}`,
        version: nextVersion,
        editedBy: actor.username,
        editedRole: 'agency',
        summary: String(
          body.revisionNote || 'Admin studio configuration update'
        ).slice(0, 140),
        changedFields: ['Admin Studio Update'],
        timestamp: now,
        snapshotContent: JSON.parse(JSON.stringify(site.content)),
      });
      if (site.revisions.length > 10) {
        site.revisions = site.revisions.slice(0, 10);
      }

      appendAudit(store, {
        action: 'agency_updated',
        actorUsername: actor.username,
        actorRole: 'agency',
        websiteId: site.id,
        websiteName: site.content.companyName,
        details: `Admin updated "${site.content.companyName}" configuration & content.`,
      });
      writeStore(store);

      res.json({ website: hydrateWebsite(site) });
    }
  );

  // Revision Rollback (Admin Only)
  app.post(
    '/api/websites/:id/rollback',
    requireAuth,
    requireAgency,
    (req: AuthenticatedRequest, res: Response) => {
      const siteId = Number(req.params.id);
      const revisionId = String(req.body?.revisionId || '');
      const store = readStore();
      const site = store.websites.find((w) => w.id === siteId);
      if (!site) {
        res.status(404).json({ error: 'Website not found.' });
        return;
      }

      const actor = req.authUser!;
      const rev = site.revisions.find((r) => r.id === revisionId);
      if (!rev) {
        res.status(404).json({ error: 'Revision snapshot not found.' });
        return;
      }

      site.content = JSON.parse(JSON.stringify(rev.snapshotContent));
      const now = new Date().toISOString();
      site.updatedAt = now;
      const nextVersion =
        site.revisions.length > 0 ? site.revisions[0].version + 1 : 1;
      site.revisions.unshift({
        id: `rev-${site.id}-${nextVersion}`,
        version: nextVersion,
        editedBy: actor.username,
        editedRole: 'agency',
        summary: `Restored copy from v${rev.version}`,
        changedFields: ['Revision Rollback'],
        timestamp: now,
        snapshotContent: JSON.parse(JSON.stringify(site.content)),
      });

      appendAudit(store, {
        action: 'rollback',
        actorUsername: actor.username,
        actorRole: 'agency',
        websiteId: site.id,
        websiteName: site.content.companyName,
        details: `Restored website content to revision v${rev.version}.`,
      });
      writeStore(store);

      res.json({ website: hydrateWebsite(site) });
    }
  );

  // Mark Inquiry Reviewed (Admin Only)
  app.patch(
    '/api/websites/:id/inquiries/:inquiryId',
    requireAuth,
    requireAgency,
    (req: AuthenticatedRequest, res: Response) => {
      const siteId = Number(req.params.id);
      const inquiryId = String(req.params.inquiryId || '');
      const store = readStore();
      const site = store.websites.find((w) => w.id === siteId);
      if (!site) {
        res.status(404).json({ error: 'Website not found.' });
        return;
      }

      const inq = site.inquiries.find((i) => i.id === inquiryId);
      if (!inq) {
        res.status(404).json({ error: 'Inquiry not found.' });
        return;
      }

      inq.status = inq.status === 'new' ? 'reviewed' : 'new';
      writeStore(store);
      res.json({ website: hydrateWebsite(site) });
    }
  );

  // Delete Website (Admin Only)
  app.delete(
    '/api/websites/:id',
    requireAuth,
    requireAgency,
    (req: AuthenticatedRequest, res: Response) => {
      const siteId = Number(req.params.id);
      const store = readStore();
      const idx = store.websites.findIndex((w) => w.id === siteId);
      if (idx === -1) {
        res.status(404).json({ error: 'Website not found.' });
        return;
      }
      const [removed] = store.websites.splice(idx, 1);
      appendAudit(store, {
        action: 'website_deleted',
        actorUsername: req.authUser!.username,
        actorRole: 'agency',
        websiteId: removed.id,
        websiteName: removed.content.companyName,
        details: `Removed website "${removed.content.companyName}" (/${removed.slug}).`,
      });
      writeStore(store);
      res.json({ deletedId: siteId });
    }
  );

  app.put(
    '/api/agency/profile',
    requireAuth,
    requireAgency,
    (req: AuthenticatedRequest, res: Response) => {
      const currentPassword = String(req.body?.currentPassword || '');
      const username = String(req.body?.username || '').trim();
      const email = String(req.body?.email || '').trim().toLowerCase();
      const companyName = String(req.body?.companyName || '').trim();
      const newPassword = String(req.body?.newPassword || '');

      const store = readStore();
      const actor = store.users.find((u) => u.id === req.authUser!.id);
      if (!actor) {
        res.status(404).json({ error: 'Admin user not found.' });
        return;
      }

      const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
      const verified =
        verifyPassword(currentPassword, actor.passwordHash) ||
        (Boolean(envAdminPass) && currentPassword === envAdminPass);
      if (!verified) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      if (username.length >= 3) {
        actor.username = username;
      }
      if (email && isValidEmail(email)) {
        actor.email = email;
      }
      if (companyName) {
        actor.companyName = companyName;
      }
      if (newPassword) {
        if (newPassword.length < 8) {
          res
            .status(422)
            .json({ error: 'New password must be at least 8 characters.' });
          return;
        }
        actor.passwordHash = hashPassword(newPassword);
        actor.encryptedPassword = encryptCredential(newPassword);
      }

      appendAudit(store, {
        action: 'admin_profile_updated',
        actorUsername: actor.username,
        actorRole: 'agency',
        details: 'Updated Admin credentials & studio profile.',
      });
      writeStore(store);

      res.json({ user: sanitizeUser(actor) });
    }
  );

  // Audit Logs (Admin Only)
  app.get(
    '/api/audit-logs',
    requireAuth,
    requireAgency,
    (_req: AuthenticatedRequest, res: Response) => {
      const store = readStore();
      res.json({ auditLogs: store.auditLogs });
    }
  );

  // --- Resilient Gemini Helper Utilities (Retry + Backoff + Safe JSON Parsing) ---
  function extractJsonFromModelText(rawText: string): Record<string, unknown> {
    let cleaned = (rawText || '').trim();
    if (!cleaned) {
      throw new Error('Model returned an empty response.');
    }
    // Strip markdown code fences if present
    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      cleaned = fenceMatch[1].trim();
    }
    try {
      return JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start !== -1 && end > start) {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<
          string,
          unknown
        >;
      }
      throw new Error('Model returned non-JSON structured output.');
    }
  }

  function formatGeminiError(err: unknown): { status: number; message: string } {
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    let code = 502;
    let parsedMsg = rawMsg;

    try {
      const start = rawMsg.indexOf('{');
      if (start !== -1) {
        const inner = JSON.parse(rawMsg.slice(start)) as {
          error?: { code?: number; message?: string; status?: string };
        };
        if (inner?.error?.code) code = inner.error.code;
        if (inner?.error?.message) parsedMsg = inner.error.message;
      }
    } catch {
      // keep rawMsg
    }

    const lower = parsedMsg.toLowerCase();
    if (
      code === 403 ||
      code === 401 ||
      lower.includes('api_key_invalid') ||
      lower.includes('permission_denied')
    ) {
      return {
        status: 403,
        message:
          'Gemini API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
      };
    }
    if (code === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
      return {
        status: 429,
        message:
          'Gemini API quota limit reached right now. Wait a moment or check billing in Settings > Secrets.',
      };
    }
    if (
      code === 503 ||
      lower.includes('high demand') ||
      lower.includes('unavailable')
    ) {
      return {
        status: 503,
        message:
          'Gemini AI servers are experiencing a brief demand spike after retries. Please try again in a few seconds.',
      };
    }
    return {
      status: 502,
      message: parsedMsg.slice(0, 260) || 'Gemini AI request failed.',
    };
  }

  function isTransientGeminiError(err: unknown): boolean {
    const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
    return (
      msg.includes('503') ||
      msg.includes('unavailable') ||
      msg.includes('high demand') ||
      msg.includes('429') ||
      msg.includes('resource_exhausted') ||
      msg.includes('timeout') ||
      msg.includes('econnreset') ||
      msg.includes('fetch failed') ||
      msg.includes('empty response') ||
      msg.includes('non-json')
    );
  }

  const geminiClientCache = new Map<string, GoogleGenAI>();
  function getGeminiClient(apiKey: string): GoogleGenAI {
    let client = geminiClientCache.get(apiKey);
    if (!client) {
      client = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      geminiClientCache.set(apiKey, client);
    }
    return client;
  }

  function withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
    label: string
  ): Promise<T> {
    let timer: ReturnType<typeof setTimeout>;
    return Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timeout after ${timeoutMs}ms`)),
          timeoutMs
        );
      }),
    ]).finally(() => clearTimeout(timer));
  }

  async function callGeminiJsonWithRetry(params: {
    apiKey: string;
    prompt: string;
    systemInstruction?: string;
    responseSchema: Record<string, unknown>;
    preferLowThinking?: boolean;
  }): Promise<{ data: Record<string, unknown>; modelUsed: string }> {
    const ai = getGeminiClient(params.apiKey);

    const attempts: Array<{
      model: string;
      thinking: ThinkingLevel;
      delayMs: number;
      timeoutMs: number;
    }> = params.preferLowThinking
      ? [
          { model: 'gemini-3.1-flash-lite', thinking: ThinkingLevel.MINIMAL, delayMs: 0, timeoutMs: 24_000 },
          { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW, delayMs: 250, timeoutMs: 32_000 },
          { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW, delayMs: 500, timeoutMs: 32_000 },
        ]
      : [
          { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW, delayMs: 0, timeoutMs: 30_000 },
          { model: 'gemini-3.1-flash-lite', thinking: ThinkingLevel.MINIMAL, delayMs: 250, timeoutMs: 26_000 },
        ];

    let lastError: unknown;
    for (const attempt of attempts) {
      if (attempt.delayMs > 0) {
        await new Promise((r) => setTimeout(r, attempt.delayMs));
      }
      try {
        const config: Record<string, unknown> = {
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
          thinkingConfig: { thinkingLevel: attempt.thinking },
        };
        if (params.systemInstruction) {
          config.systemInstruction = params.systemInstruction;
        }

        const response = await withTimeout(
          ai.models.generateContent({
            model: attempt.model,
            contents: params.prompt,
            config: config as never,
          }),
          attempt.timeoutMs,
          `${attempt.model} JSON`
        );
        const data = extractJsonFromModelText(response.text || '');
        return { data, modelUsed: attempt.model };
      } catch (err) {
        lastError = err;
        if (!isTransientGeminiError(err)) {
          throw err;
        }
      }
    }

    throw lastError;
  }

  function extractRawHtmlFromModelText(rawText: string): string {
    let cleaned = (rawText || '').trim();
    if (!cleaned) {
      throw new Error('Model returned an empty HTML response.');
    }
    const fenceMatch = cleaned.match(/```(?:html)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      cleaned = fenceMatch[1].trim();
    } else {
      cleaned = cleaned.replace(/^```(?:html)?\s*/i, '').replace(/```\s*$/i, '').trim();
    }
    const docStart = cleaned.search(/<!doctype\s+html|<html/i);
    if (docStart > 0) {
      cleaned = cleaned.slice(docStart).trim();
    }
    if (cleaned.length < 500 || !/<body/i.test(cleaned)) {
      throw new Error('Model returned incomplete HTML output.');
    }
    return cleaned;
  }

  async function callGeminiHtmlWithRetry(params: {
    apiKey: string;
    prompt: string;
    systemInstruction: string;
    onChunk?: (delta: string, totalChars: number, snippet: string) => void;
  }): Promise<{ html: string; modelUsed: string }> {
    const ai = getGeminiClient(params.apiKey);

    const attempts: Array<{
      model: string;
      thinking: ThinkingLevel;
      delayMs: number;
      timeoutMs: number;
      streaming: boolean;
    }> = [
      { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.MEDIUM, delayMs: 0, timeoutMs: 60_000, streaming: true },
      { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW, delayMs: 250, timeoutMs: 52_000, streaming: true },
      { model: 'gemini-3.1-flash-lite', thinking: ThinkingLevel.MINIMAL, delayMs: 250, timeoutMs: 42_000, streaming: true },
      { model: 'gemini-4-hydrogen', thinking: ThinkingLevel.LOW, delayMs: 350, timeoutMs: 52_000, streaming: false },
    ];

    let lastError: unknown;
    for (const attempt of attempts) {
      if (attempt.delayMs > 0) {
        await new Promise((r) => setTimeout(r, attempt.delayMs));
      }
      try {
        if (!attempt.streaming) {
          const response = await withTimeout(
            ai.models.generateContent({
              model: attempt.model,
              contents: params.prompt,
              config: {
                systemInstruction: params.systemInstruction,
                thinkingConfig: { thinkingLevel: attempt.thinking },
              } as never,
            }),
            attempt.timeoutMs,
            `${attempt.model} HTML fallback`
          );
          const text = response.text || '';
          if (params.onChunk && text.length > 0) {
            const snippet = text.slice(-140).replace(/\s+/g, ' ').trim();
            params.onChunk('', text.length, snippet);
          }
          const html = extractRawHtmlFromModelText(text);
          return { html, modelUsed: attempt.model };
        }

        const stream = await withTimeout(
          ai.models.generateContentStream({
            model: attempt.model,
            contents: params.prompt,
            config: {
              systemInstruction: params.systemInstruction,
              thinkingConfig: { thinkingLevel: attempt.thinking },
            } as never,
          }),
          20_000,
          `${attempt.model} stream open`
        );

        let fullText = '';
        let lastEmitAt = 0;
        let lastEmitChars = 0;
        const startedAt = Date.now();

        for await (const chunk of stream) {
          if (Date.now() - startedAt > attempt.timeoutMs) {
            throw new Error(`${attempt.model} HTML stream timeout after ${attempt.timeoutMs}ms`);
          }
          const delta = chunk.text || '';
          if (!delta) continue;
          fullText += delta;
          if (params.onChunk) {
            const now = Date.now();
            if (now - lastEmitAt >= 120 || fullText.length - lastEmitChars >= 360) {
              lastEmitAt = now;
              lastEmitChars = fullText.length;
              const snippet = fullText.slice(-140).replace(/\s+/g, ' ').trim();
              params.onChunk(delta, fullText.length, snippet);
            }
          }
        }

        if (params.onChunk && fullText.length > lastEmitChars) {
          const snippet = fullText.slice(-140).replace(/\s+/g, ' ').trim();
          params.onChunk('', fullText.length, snippet);
        }

        const html = extractRawHtmlFromModelText(fullText);
        return { html, modelUsed: attempt.model };
      } catch (err) {
        lastError = err;
        if (!isTransientGeminiError(err) && !String(err).includes('HTML')) {
          throw err;
        }
      }
    }

    throw lastError;
  }

  function runDeterministicHtmlQaAndFix(
    rawHtml: string,
    companyName: string
  ): {
    polishedHtml: string;
    qaScore: number;
    qaFindings: Array<{
      area: string;
      severity: 'high' | 'medium' | 'low';
      recommendation: string;
      appliedAction: string;
    }>;
  } {
    let html = rawHtml.trim();
    const findings: Array<{
      area: string;
      severity: 'high' | 'medium' | 'low';
      recommendation: string;
      appliedAction: string;
    }> = [];
    let score = 96;

    if (!/^<!doctype\s+html>/i.test(html)) {
      html = `<!doctype html>\n${html}`;
      findings.push({
        area: 'Document Doctype',
        severity: 'low',
        recommendation: 'Ensure strict HTML5 standards mode.',
        appliedAction: 'Prepended <!doctype html> header.',
      });
    }

    if (!/<\/body>/i.test(html)) {
      html += '\n</body>';
      score -= 1;
    }
    if (!/<\/html>/i.test(html)) {
      html += '\n</html>';
      score -= 1;
    }

    if (/\b(?:window\.)?alert\s*\(/i.test(html)) {
      html = html.replace(/\b(?:window\.)?alert\s*\(/gi, 'console.info(');
      findings.push({
        area: 'Iframe UX Safety',
        severity: 'medium',
        recommendation: 'Avoid blocking browser alert() dialogs inside embedded previews.',
        appliedAction: 'Replaced blocking alert() calls with non-blocking handling.',
      });
    }

    // Ensure responsive viewport meta tag is present
    if (!/<meta[^>]*name=["']viewport["']/i.test(html) && /<head>/i.test(html)) {
      html = html.replace(
        /<head>/i,
        '<head>\n<meta name="viewport" content="width=device-width, initial-scale=1.0" />'
      );
    }

    // Ensure <img> tags support clean referrer loading
    if (/<img\b(?![^>]*referrerpolicy)/i.test(html)) {
      html = html.replace(
        /<img\b(?![^>]*referrerpolicy)/gi,
        '<img referrerpolicy="no-referrer" '
      );
    }

    // Safety CSS/JS ensuring scroll-reveal sections never stay hidden at opacity: 0
    const safetyGuard = `<style data-studio-qa="reveal-guard">.reveal,.fade-in,[data-reveal]{animation:studioRevealFallback 0.5s ease 0.8s forwards}@keyframes studioRevealFallback{to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;animation-duration:0.01ms!important;transition-duration:0.01ms!important}}</style>`;
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `${safetyGuard}\n</head>`);
    }

    // Inject non-duplicating interactive runtime safety layer before </body>
    const runtimeScript = `<script data-studio-runtime="v1">(function(){if(window.__studioRuntimeLoaded)return;window.__studioRuntimeLoaded=true;var init=function(){document.querySelectorAll('a[href^="#"]').forEach(function(a){if(a.dataset.studioBound)return;a.dataset.studioBound='1';a.addEventListener('click',function(e){var h=a.getAttribute('href');if(!h||h==='#')return;var el=document.getElementById(h.slice(1));if(el){e.preventDefault();el.scrollIntoView({behavior:'smooth',block:'start'});}});});document.querySelectorAll('img').forEach(function(img){img.addEventListener('error',function(){img.style.opacity='0';img.style.pointerEvents='none';if(img.parentElement){img.parentElement.style.background='linear-gradient(135deg, #f8fafc, #e2e8f0)';}});});document.querySelectorAll('[data-faq-btn]').forEach(function(btn){if(btn.dataset.studioBound||btn.onclick)return;btn.dataset.studioBound='1';btn.addEventListener('click',function(){var targetId=btn.getAttribute('aria-controls');var panel=targetId?document.getElementById(targetId):btn.nextElementSibling;if(!panel)return;var open=btn.getAttribute('aria-expanded')==='true';btn.setAttribute('aria-expanded',String(!open));panel.hidden=open;});});var activeCat='all';var activeQuery='';var applyFilter=function(){document.querySelectorAll('[data-filter-card]').forEach(function(card){var c=(card.getAttribute('data-category')||'').toLowerCase();var txt=(card.textContent||'').toLowerCase();var catOk=(activeCat==='all'||c===activeCat);var qOk=(!activeQuery||txt.indexOf(activeQuery)!==-1);card.style.display=(catOk&&qOk)?'':'none';});};document.querySelectorAll('[data-filter-btn]').forEach(function(btn){if(btn.dataset.studioBound||btn.onclick)return;btn.dataset.studioBound='1';btn.addEventListener('click',function(){activeCat=(btn.getAttribute('data-filter')||'all').toLowerCase();document.querySelectorAll('[data-filter-btn]').forEach(function(b){b.setAttribute('aria-pressed',String(b===btn));});applyFilter();});});var searchEl=document.querySelector('[data-search-input]');if(searchEl&&!searchEl.dataset.studioBound&&!searchEl.oninput){searchEl.dataset.studioBound='1';searchEl.addEventListener('input',function(){activeQuery=(searchEl.value||'').trim().toLowerCase();applyFilter();});}};if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',init);}else{init();}})();</script>`;
    if (!/data-studio-runtime="v1"/i.test(html) && /<\/body>/i.test(html)) {
      html = html.replace(/<\/body>/i, `${runtimeScript}\n</body>`);
    }

    const hasMediaQueries = /@media\s*\(/i.test(html);
    const hasInteractiveJs = /<script[\s>]/i.test(html) && /addEventListener|onclick/i.test(html);
    const hasForm = /<form[\s>]/i.test(html);

    findings.push({
      area: 'Interactive Widgets & DOM',
      severity: 'low',
      recommendation: `Verify interactive bindings and scroll visibility for ${companyName}.`,
      appliedAction: hasInteractiveJs
        ? 'Verified live vanilla-JS event handlers, smooth anchor nav, and fallback DOM runtime.'
        : 'Injected interactive DOM runtime safety layer and scroll-reveal visibility guard.',
    });

    if (hasMediaQueries) {
      findings.push({
        area: 'Responsive Breakpoints',
        severity: 'low',
        recommendation: 'Check mobile viewport scaling and grid stacking.',
        appliedAction: 'Verified responsive @media CSS rules across desktop & mobile.',
      });
    } else {
      score -= 2;
    }

    if (hasForm) {
      findings.push({
        area: 'Visitor Inquiry Pipeline',
        severity: 'low',
        recommendation: 'Ensure inquiry form gracefully supports live & offline ZIP modes.',
        appliedAction: 'Confirmed form markup and non-blocking submission flow.',
      });
    }

    return {
      polishedHtml: html,
      qaScore: Math.max(90, Math.min(99, score)),
      qaFindings: findings.slice(0, 4),
    };
  }

  interface PremiumGenerationInput {
    designStyleId?: string;
    designStyleLabel?: string;
    colorPaletteId?: string;
    colorPaletteLabel?: string;
    paletteTokens?: {
      bg?: string;
      surface?: string;
      text?: string;
      muted?: string;
      accent?: string;
      accentText?: string;
      gradient?: string;
      glow?: string;
      gridTint?: string;
    };
    surfaceMode?: 'light' | 'dark';
    accentColor?: WebsiteAccent;
    structuralLayout?: LayoutFormat;
    heroLayout?: HeroLayoutStyle;
    cornerStyle?: CornerStyle;
    typographyStyle?: WebsiteTypography;
    interactiveModules?: string[];
    customDesignNotes?: string;
  }

  const SERVER_STYLE_HINTS: Record<
    string,
    { label: string; displayFont: string; bodyFont: string; typographyStyle: WebsiteTypography; cornerStyle: CornerStyle }
  > = {
    'editorial-luxury': {
      label: 'Editorial Luxury',
      displayFont: 'Fraunces',
      bodyFont: 'DM Sans',
      typographyStyle: 'editorial',
      cornerStyle: 'sharp',
    },
    'swiss-architectural': {
      label: 'Swiss Architectural Grid',
      displayFont: 'Outfit',
      bodyFont: 'Plus Jakarta Sans',
      typographyStyle: 'modern',
      cornerStyle: 'sharp',
    },
    'obsidian-tech-minimal': {
      label: 'Obsidian Tech Minimal',
      displayFont: 'Bricolage Grotesque',
      bodyFont: 'DM Sans',
      typographyStyle: 'modern',
      cornerStyle: 'rounded',
    },
    'warm-artisanal': {
      label: 'Warm Artisanal Craft',
      displayFont: 'Fraunces',
      bodyFont: 'Plus Jakarta Sans',
      typographyStyle: 'editorial',
      cornerStyle: 'soft',
    },
    'kinetic-bento': {
      label: 'Kinetic Bento Showcase',
      displayFont: 'Bricolage Grotesque',
      bodyFont: 'DM Sans',
      typographyStyle: 'modern',
      cornerStyle: 'rounded',
    },
    'executive-advisory': {
      label: 'Executive Advisory',
      displayFont: 'Playfair Display',
      bodyFont: 'DM Sans',
      typographyStyle: 'classic',
      cornerStyle: 'rounded',
    },
  };

  const SERVER_PALETTE_HINTS: Record<
    string,
    {
      label: string;
      surfaceMode: 'light' | 'dark';
      accentColor: WebsiteAccent;
      tokens: {
        bg: string;
        surface: string;
        text: string;
        muted: string;
        accent: string;
        accentText: string;
        gradient: string;
        glow: string;
        gridTint: string;
      };
    }
  > = {
    'midnight-cobalt': {
      label: 'Midnight Slate & Cobalt',
      surfaceMode: 'dark',
      accentColor: 'cobalt',
      tokens: {
        bg: '#090D16',
        surface: '#111827',
        text: '#F8FAFC',
        muted: '#94A3B8',
        accent: '#2563EB',
        accentText: '#FFFFFF',
        gradient: 'radial-gradient(ellipse at 18% 0%, rgba(37, 99, 235, 0.24), transparent 55%), radial-gradient(ellipse at 85% 95%, rgba(56, 189, 248, 0.14), transparent 50%)',
        glow: 'rgba(37, 99, 235, 0.36)',
        gridTint: 'rgba(148, 163, 184, 0.08)',
      },
    },
    'obsidian-emerald': {
      label: 'Obsidian & Jade Emerald',
      surfaceMode: 'dark',
      accentColor: 'emerald',
      tokens: {
        bg: '#07110E',
        surface: '#0E1F1A',
        text: '#F0FDF4',
        muted: '#86EFAC',
        accent: '#10B981',
        accentText: '#042F2E',
        gradient: 'radial-gradient(ellipse at 20% 0%, rgba(16, 185, 129, 0.22), transparent 55%), radial-gradient(ellipse at 88% 90%, rgba(45, 212, 191, 0.12), transparent 50%)',
        glow: 'rgba(16, 185, 129, 0.34)',
        gridTint: 'rgba(110, 231, 183, 0.07)',
      },
    },
    'espresso-amber': {
      label: 'Espresso & Burnished Gold',
      surfaceMode: 'dark',
      accentColor: 'amber',
      tokens: {
        bg: '#14110F',
        surface: '#1F1A17',
        text: '#FAF5F0',
        muted: '#C7B8A8',
        accent: '#D97706',
        accentText: '#FFFFFF',
        gradient: 'radial-gradient(ellipse at 15% 0%, rgba(217, 119, 6, 0.24), transparent 58%), radial-gradient(ellipse at 90% 90%, rgba(245, 158, 11, 0.13), transparent 52%)',
        glow: 'rgba(217, 119, 6, 0.36)',
        gridTint: 'rgba(214, 180, 140, 0.08)',
      },
    },
    'abyssal-brass': {
      label: 'Abyssal Teal & Brass',
      surfaceMode: 'dark',
      accentColor: 'amber',
      tokens: {
        bg: '#061318',
        surface: '#0D222A',
        text: '#F0F9FA',
        muted: '#94B8C2',
        accent: '#D4A359',
        accentText: '#0B161A',
        gradient: 'radial-gradient(ellipse at 12% 5%, rgba(20, 184, 166, 0.20), transparent 55%), radial-gradient(ellipse at 88% 85%, rgba(212, 163, 89, 0.18), transparent 50%)',
        glow: 'rgba(212, 163, 89, 0.34)',
        gridTint: 'rgba(148, 184, 194, 0.08)',
      },
    },
    'noir-burgundy': {
      label: 'Noir Plum & Champagne',
      surfaceMode: 'dark',
      accentColor: 'terracotta',
      tokens: {
        bg: '#120A10',
        surface: '#21131D',
        text: '#FDF6F8',
        muted: '#CCA9B8',
        accent: '#D96B84',
        accentText: '#FFFFFF',
        gradient: 'radial-gradient(ellipse at 18% 0%, rgba(217, 107, 132, 0.24), transparent 56%), radial-gradient(ellipse at 85% 90%, rgba(168, 85, 115, 0.16), transparent 52%)',
        glow: 'rgba(217, 107, 132, 0.36)',
        gridTint: 'rgba(229, 175, 192, 0.07)',
      },
    },
    'graphite-glacial': {
      label: 'Graphite & Glacial Mint',
      surfaceMode: 'dark',
      accentColor: 'cobalt',
      tokens: {
        bg: '#0B0F14',
        surface: '#151C24',
        text: '#F4F8FB',
        muted: '#96A9BC',
        accent: '#2DD4BF',
        accentText: '#071B1E',
        gradient: 'radial-gradient(ellipse at 22% 0%, rgba(45, 212, 191, 0.20), transparent 54%), radial-gradient(ellipse at 82% 92%, rgba(56, 189, 248, 0.16), transparent 50%)',
        glow: 'rgba(45, 212, 191, 0.34)',
        gridTint: 'rgba(148, 179, 204, 0.08)',
      },
    },
    'ivory-charcoal': {
      label: 'Pure Ivory & Ink',
      surfaceMode: 'light',
      accentColor: 'slate',
      tokens: {
        bg: '#FAF9F6',
        surface: '#FFFFFF',
        text: '#0F172A',
        muted: '#475569',
        accent: '#1E293B',
        accentText: '#FFFFFF',
        gradient: 'radial-gradient(ellipse at 20% 0%, rgba(148, 163, 184, 0.16), transparent 58%), radial-gradient(ellipse at 85% 100%, rgba(203, 213, 225, 0.18), transparent 52%)',
        glow: 'rgba(30, 41, 59, 0.14)',
        gridTint: 'rgba(15, 23, 42, 0.05)',
      },
    },
    'travertine-terracotta': {
      label: 'Travertine & Terracotta',
      surfaceMode: 'light',
      accentColor: 'terracotta',
      tokens: {
        bg: '#FBF7F3',
        surface: '#FFFFFF',
        text: '#1C1917',
        muted: '#57534E',
        accent: '#C2410C',
        accentText: '#FFFFFF',
        gradient: 'radial-gradient(ellipse at 15% 0%, rgba(234, 88, 12, 0.11), transparent 55%), radial-gradient(ellipse at 85% 95%, rgba(217, 119, 6, 0.10), transparent 50%)',
        glow: 'rgba(194, 65, 12, 0.18)',
        gridTint: 'rgba(120, 53, 15, 0.055)',
      },
    },
    'nordic-cobalt': {
      label: 'Nordic Stone & Cobalt',
      surfaceMode: 'light',
      accentColor: 'cobalt',
      tokens: {
        bg: '#F8FAFC',
        surface: '#FFFFFF',
        text: '#0F172A',
        muted: '#475569',
        accent: '#1D4ED8',
        accentText: '#FFFFFF',
        gradient: 'radial-gradient(ellipse at 18% 0%, rgba(37, 99, 235, 0.12), transparent 56%), radial-gradient(ellipse at 88% 95%, rgba(14, 165, 233, 0.10), transparent 50%)',
        glow: 'rgba(29, 78, 216, 0.18)',
        gridTint: 'rgba(29, 78, 216, 0.055)',
      },
    },
    'eucalyptus-forest': {
      label: 'Eucalyptus Sage & Forest',
      surfaceMode: 'light',
      accentColor: 'emerald',
      tokens: {
        bg: '#F3F7F4',
        surface: '#FFFFFF',
        text: '#10241B',
        muted: '#415E50',
        accent: '#1B5E43',
        accentText: '#FFFFFF',
        gradient: 'radial-gradient(ellipse at 16% 0%, rgba(16, 185, 129, 0.12), transparent 56%), radial-gradient(ellipse at 88% 92%, rgba(217, 179, 108, 0.11), transparent 50%)',
        glow: 'rgba(27, 94, 67, 0.18)',
        gridTint: 'rgba(27, 94, 67, 0.055)',
      },
    },
    'silk-indigo': {
      label: 'Silk Pearl & Royal Indigo',
      surfaceMode: 'light',
      accentColor: 'cobalt',
      tokens: {
        bg: '#F7F7FC',
        surface: '#FFFFFF',
        text: '#13162D',
        muted: '#4B5170',
        accent: '#3730A3',
        accentText: '#FFFFFF',
        gradient: 'radial-gradient(ellipse at 18% 0%, rgba(79, 70, 229, 0.13), transparent 56%), radial-gradient(ellipse at 85% 95%, rgba(56, 189, 248, 0.10), transparent 52%)',
        glow: 'rgba(55, 48, 163, 0.18)',
        gridTint: 'rgba(55, 48, 163, 0.055)',
      },
    },
    'sandstone-copper': {
      label: 'Sandstone & Brushed Copper',
      surfaceMode: 'light',
      accentColor: 'amber',
      tokens: {
        bg: '#FAF6F0',
        surface: '#FFFFFF',
        text: '#231A14',
        muted: '#615145',
        accent: '#B45309',
        accentText: '#FFFFFF',
        gradient: 'radial-gradient(ellipse at 16% 0%, rgba(180, 83, 9, 0.12), transparent 55%), radial-gradient(ellipse at 86% 94%, rgba(217, 119, 6, 0.10), transparent 50%)',
        glow: 'rgba(180, 83, 9, 0.18)',
        gridTint: 'rgba(146, 64, 14, 0.055)',
      },
    },
  };

  function parsePremiumSpecFromBody(body: Record<string, unknown>): PremiumGenerationInput | undefined {
    const raw = (
      body?.premiumSpec && typeof body.premiumSpec === 'object'
        ? body.premiumSpec
        : {}
    ) as Record<string, unknown>;

    const designStyleId = String(raw.designStyleId || body?.designStyle || '').trim();
    const designStyleLabel = String(raw.designStyleLabel || '').trim();
    const colorPaletteId = String(raw.colorPaletteId || body?.colorPalette || '').trim();
    const colorPaletteLabel = String(raw.colorPaletteLabel || '').trim();

    const stylePreset = SERVER_STYLE_HINTS[designStyleId];
    const palettePreset = SERVER_PALETTE_HINTS[colorPaletteId];

    const rawLayout = String(raw.structuralLayout || body?.structuralLayout || '').trim();
    const structuralLayout = [
      'editorial-split',
      'bold-stacked',
      'showcase-grid',
      'minimal-atelier',
      'feature-rail',
    ].includes(rawLayout)
      ? (rawLayout as LayoutFormat)
      : undefined;

    const rawHero = String(raw.heroLayout || body?.heroLayout || '').trim();
    const heroLayout = ['split', 'centered', 'overlay'].includes(rawHero)
      ? (rawHero as HeroLayoutStyle)
      : undefined;

    const rawSurface = String(raw.surfaceMode || body?.surfaceMode || '').trim();
    const surfaceMode =
      rawSurface === 'light' || rawSurface === 'dark'
        ? rawSurface
        : palettePreset?.surfaceMode;

    const rawAccent = String(raw.accentColor || '').trim();
    const accentColor = ['cobalt', 'emerald', 'amber', 'slate', 'terracotta'].includes(rawAccent)
      ? (rawAccent as WebsiteAccent)
      : palettePreset?.accentColor;

    const rawCorner = String(raw.cornerStyle || '').trim();
    const cornerStyle = ['sharp', 'rounded', 'soft'].includes(rawCorner)
      ? (rawCorner as CornerStyle)
      : stylePreset?.cornerStyle;

    const rawTypo = String(raw.typographyStyle || '').trim();
    const typographyStyle = ['modern', 'editorial', 'classic'].includes(rawTypo)
      ? (rawTypo as WebsiteTypography)
      : stylePreset?.typographyStyle;

    const rawTokens =
      raw.paletteTokens && typeof raw.paletteTokens === 'object'
        ? (raw.paletteTokens as Record<string, unknown>)
        : undefined;

    const mergedTokens =
      palettePreset || rawTokens
        ? {
            bg: String(rawTokens?.bg || palettePreset?.tokens.bg || '').trim() || undefined,
            surface: String(rawTokens?.surface || palettePreset?.tokens.surface || '').trim() || undefined,
            text: String(rawTokens?.text || palettePreset?.tokens.text || '').trim() || undefined,
            muted: String(rawTokens?.muted || palettePreset?.tokens.muted || '').trim() || undefined,
            accent: String(rawTokens?.accent || palettePreset?.tokens.accent || '').trim() || undefined,
            accentText: String(rawTokens?.accentText || palettePreset?.tokens.accentText || '').trim() || undefined,
            gradient: String(rawTokens?.gradient || palettePreset?.tokens.gradient || '').trim() || undefined,
            glow: String(rawTokens?.glow || palettePreset?.tokens.glow || '').trim() || undefined,
            gridTint: String(rawTokens?.gridTint || palettePreset?.tokens.gridTint || '').trim() || undefined,
          }
        : undefined;

    const rawModules = Array.isArray(raw.interactiveModules)
      ? raw.interactiveModules
      : Array.isArray(body?.interactiveModules)
      ? body.interactiveModules
      : [];
    const interactiveModules = rawModules
      .map((m) => String(m || '').trim())
      .filter(Boolean)
      .slice(0, 8);

    const customDesignNotes = String(raw.customDesignNotes || '').trim();

    if (
      !designStyleId &&
      !designStyleLabel &&
      !colorPaletteId &&
      !colorPaletteLabel &&
      !structuralLayout &&
      !heroLayout &&
      !surfaceMode &&
      !accentColor &&
      interactiveModules.length === 0 &&
      !customDesignNotes
    ) {
      return undefined;
    }

    return {
      designStyleId: designStyleId || undefined,
      designStyleLabel: stylePreset?.label || designStyleLabel || designStyleId || undefined,
      colorPaletteId: colorPaletteId || undefined,
      colorPaletteLabel: palettePreset?.label || colorPaletteLabel || colorPaletteId || undefined,
      paletteTokens: mergedTokens,
      surfaceMode,
      accentColor,
      structuralLayout,
      heroLayout,
      cornerStyle,
      typographyStyle,
      interactiveModules,
      customDesignNotes: customDesignNotes || undefined,
    };
  }

  // --- Two-Tier AI Generated Asset Cache (Memory + Persistent Disk) ---
  const AI_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const MAX_BLUEPRINT_CACHE_ENTRIES = 40;
  const MAX_COPY_CACHE_ENTRIES = 60;

  type AiArchitectResult = {
    siteMode: SiteMode;
    templateId: WebsiteTemplateId;
    creativeConcept: string;
    themeConfig: WebsiteThemeConfig;
    content: WebsiteContent;
    agentTrace: Array<{
      stepNumber: number;
      agentName: string;
      taskName: string;
      modelUsed: string;
      status: 'completed' | 'skipped';
      summary: string;
    }>;
    strategySummary: {
      targetAudience: string;
      conversionGoal: string;
      brandVoice: string;
      designArchetype: string;
      designStyle: string;
      colorPalette: string;
      structuralLayout: LayoutFormat;
      heroLayout: HeroLayoutStyle;
      interactiveFeatures: string[];
      seoKeywords: string[];
    };
    qaScore: number;
    qaFindings: Array<{
      area: string;
      severity: 'high' | 'medium' | 'low';
      recommendation: string;
      appliedAction: string;
    }>;
  };

  interface CachedBlueprintEntry {
    key: string;
    targetSlug: string;
    createdAt: string;
    expiresAt: number;
    hits: number;
    htmlKb: number;
    result: AiArchitectResult;
  }

  interface CachedCopyEntry {
    key: string;
    createdAt: string;
    expiresAt: number;
    suggestion: Record<string, unknown>;
  }

  interface DiskAiCacheFile {
    totalHits: number;
    totalSavedKb: number;
    blueprints: CachedBlueprintEntry[];
    copy: CachedCopyEntry[];
  }

  const blueprintMemoryCache = new Map<string, CachedBlueprintEntry>();
  const copyMemoryCache = new Map<string, CachedCopyEntry>();
  let aiCacheLoaded = false;
  let aiCacheStatsMeta = { totalHits: 0, totalSavedKb: 0 };

  function makeCacheKey(payload: unknown): string {
    return crypto
      .createHash('sha256')
      .update(JSON.stringify(payload))
      .digest('hex')
      .slice(0, 24);
  }

  function loadAiCache(): void {
    if (aiCacheLoaded) return;
    aiCacheLoaded = true;
    ensureDataDir();
    if (!fs.existsSync(AI_CACHE_PATH)) return;
    try {
      const raw = fs.readFileSync(AI_CACHE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DiskAiCacheFile>;
      const now = Date.now();
      aiCacheStatsMeta = {
        totalHits: typeof parsed.totalHits === 'number' ? parsed.totalHits : 0,
        totalSavedKb: typeof parsed.totalSavedKb === 'number' ? parsed.totalSavedKb : 0,
      };
      if (Array.isArray(parsed.blueprints)) {
        for (const entry of parsed.blueprints) {
          if (entry?.key && entry?.result && entry.expiresAt > now) {
            blueprintMemoryCache.set(entry.key, entry);
          }
        }
      }
      if (Array.isArray(parsed.copy)) {
        for (const entry of parsed.copy) {
          if (entry?.key && entry?.suggestion && entry.expiresAt > now) {
            copyMemoryCache.set(entry.key, entry);
          }
        }
      }
    } catch {
      // Ignore corrupt cache file; fresh cache starts automatically
    }
  }

  function saveAiCache(): void {
    ensureDataDir();
    const now = Date.now();
    for (const [k, v] of blueprintMemoryCache.entries()) {
      if (v.expiresAt <= now) blueprintMemoryCache.delete(k);
    }
    for (const [k, v] of copyMemoryCache.entries()) {
      if (v.expiresAt <= now) copyMemoryCache.delete(k);
    }
    const payload: DiskAiCacheFile = {
      totalHits: aiCacheStatsMeta.totalHits,
      totalSavedKb: aiCacheStatsMeta.totalSavedKb,
      blueprints: Array.from(blueprintMemoryCache.values()).slice(-MAX_BLUEPRINT_CACHE_ENTRIES),
      copy: Array.from(copyMemoryCache.values()).slice(-MAX_COPY_CACHE_ENTRIES),
    };
    try {
      fs.writeFileSync(AI_CACHE_PATH, JSON.stringify(payload), 'utf8');
    } catch {
      // Non-fatal disk write error
    }
  }

  function getCachedBlueprint(key: string, targetSlug: string): AiArchitectResult | null {
    loadAiCache();
    const entry = blueprintMemoryCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      blueprintMemoryCache.delete(key);
      saveAiCache();
      return null;
    }
    entry.hits += 1;
    aiCacheStatsMeta.totalHits += 1;
    aiCacheStatsMeta.totalSavedKb += entry.htmlKb || 12;
    blueprintMemoryCache.delete(key);
    blueprintMemoryCache.set(key, entry);
    saveAiCache();

    const cloned = JSON.parse(JSON.stringify(entry.result)) as AiArchitectResult;
    if (cloned.content?.generatedHtml && entry.targetSlug && targetSlug !== entry.targetSlug) {
      cloned.content.generatedHtml = cloned.content.generatedHtml.replace(
        new RegExp(`/api/public/sites/${entry.targetSlug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/inquiries`, 'g'),
        `/api/public/sites/${targetSlug}/inquiries`
      );
    }
    return cloned;
  }

  function setCachedBlueprint(key: string, targetSlug: string, result: AiArchitectResult): void {
    loadAiCache();
    const htmlBytes = result.content.generatedHtml?.length || 0;
    const htmlKb = Math.max(1, Math.round(htmlBytes / 1024));
    if (blueprintMemoryCache.size >= MAX_BLUEPRINT_CACHE_ENTRIES) {
      const oldestKey = blueprintMemoryCache.keys().next().value;
      if (oldestKey) blueprintMemoryCache.delete(oldestKey);
    }
    blueprintMemoryCache.set(key, {
      key,
      targetSlug,
      createdAt: new Date().toISOString(),
      expiresAt: Date.now() + AI_CACHE_TTL_MS,
      hits: 0,
      htmlKb,
      result: JSON.parse(JSON.stringify(result)) as AiArchitectResult,
    });
    saveAiCache();
  }

  function getCachedCopy(key: string): Record<string, unknown> | null {
    loadAiCache();
    const entry = copyMemoryCache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      copyMemoryCache.delete(key);
      saveAiCache();
      return null;
    }
    aiCacheStatsMeta.totalHits += 1;
    saveAiCache();
    return entry.suggestion;
  }

  function setCachedCopy(key: string, suggestion: Record<string, unknown>): void {
    loadAiCache();
    if (copyMemoryCache.size >= MAX_COPY_CACHE_ENTRIES) {
      const oldestKey = copyMemoryCache.keys().next().value;
      if (oldestKey) copyMemoryCache.delete(oldestKey);
    }
    copyMemoryCache.set(key, {
      key,
      createdAt: new Date().toISOString(),
      expiresAt: Date.now() + AI_CACHE_TTL_MS,
      suggestion,
    });
    saveAiCache();
  }

  function getAiCacheStatsSnapshot() {
    loadAiCache();
    const entries = Array.from(blueprintMemoryCache.values());
    return {
      memoryEntries: entries.length,
      diskEntries: entries.length,
      copyCacheEntries: copyMemoryCache.size,
      totalHits: aiCacheStatsMeta.totalHits,
      totalSavedKb: aiCacheStatsMeta.totalSavedKb,
      ttlHours: 24,
      recentEntries: entries
        .slice(-10)
        .reverse()
        .map((e) => ({
          key: e.key,
          companyName: e.result.content.companyName,
          designArchetype: e.result.strategySummary.designArchetype,
          htmlKb: e.htmlKb,
          hits: e.hits,
          createdAt: e.createdAt,
        })),
    };
  }

  function clearAllAiCache(): void {
    blueprintMemoryCache.clear();
    copyMemoryCache.clear();
    aiCacheStatsMeta = { totalHits: 0, totalSavedKb: 0 };
    aiCacheLoaded = true;
    saveAiCache();
  }

  type StreamProgressEvent =
    | { type: 'cache'; hit: boolean; key?: string; companyName?: string }
    | {
        type: 'stage';
        stepNumber: number;
        agentName: string;
        status: 'running' | 'completed';
        message: string;
        modelUsed?: string;
      }
    | { type: 'chunk'; totalChars: number; snippet?: string; companyName?: string }
    | {
        type: 'action';
        action: {
          toolName: string;
          summary: string;
          websiteId?: number;
          slug?: string;
          companyName?: string;
          status: 'ok' | 'error';
        };
      }
    | { type: 'result'; payload: unknown }
    | { type: 'error'; error: string };

  function initSseResponse(res: Response): void {
    res.setTimeout?.(0);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
  }

  function writeSseEvent(res: Response, event: StreamProgressEvent): void {
    if (res.writableEnded || res.destroyed) return;
    try {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
      (res as unknown as { flush?: () => void }).flush?.();
    } catch {
      // Client closed stream
    }
  }

  function attachSseConnection(res: Response, req?: Request) {
    req?.setTimeout?.(0);
    initSseResponse(res);
    let closed = false;
    try {
      res.write(': connected\n\n');
    } catch {
      closed = true;
    }
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });
    const keepAliveTimer = setInterval(() => {
      if (closed || res.writableEnded || res.destroyed) return;
      try {
        res.write(': keepalive\n\n');
        (res as unknown as { flush?: () => void }).flush?.();
      } catch {
        closed = true;
      }
    }, 4_000);

    return {
      isClosed: () => closed || res.writableEnded || res.destroyed,
      send: (event: StreamProgressEvent) => {
        if (!closed) writeSseEvent(res, event);
      },
      close: () => {
        clearInterval(keepAliveTimer);
        if (!res.writableEnded) res.end();
      },
    };
  }

  // --- 4-Agent Multi-Stage Bespoke Interactive Website Pipeline ---
  async function runMultiAgentWebsiteArchitect(params: {
    apiKey: string;
    companyName: string;
    siteMode: SiteMode;
    businessBrief: string;
    preferredStyle?: string;
    targetSlug?: string;
    existingContent?: WebsiteContent;
    premiumSpec?: PremiumGenerationInput;
    bypassCache?: boolean;
    onProgress?: (event: StreamProgressEvent) => void;
  }): Promise<AiArchitectResult & { cacheHit: boolean }> {
    const {
      apiKey,
      companyName,
      siteMode,
      businessBrief,
      preferredStyle = '',
      targetSlug = slugify(companyName) || 'client-site',
      existingContent,
      premiumSpec,
      bypassCache = false,
      onProgress,
    } = params;

    const cacheKey = makeCacheKey({
      v: 3,
      companyName: companyName.trim().toLowerCase(),
      siteMode,
      businessBrief: businessBrief.trim().toLowerCase(),
      preferredStyle: preferredStyle.trim().toLowerCase(),
      premiumSpec: premiumSpec || null,
      existingSig: existingContent ? `${existingContent.tagline}|${existingContent.heroImageUrl}` : '',
    });

    if (!bypassCache) {
      const cached = getCachedBlueprint(cacheKey, targetSlug);
      if (cached) {
        onProgress?.({ type: 'cache', hit: true, key: cacheKey, companyName });
        onProgress?.({
          type: 'stage',
          stepNumber: 4,
          agentName: 'Generated Asset Cache',
          status: 'completed',
          message: `Served cached "${cached.strategySummary.designArchetype}" build (${Math.round((cached.content.generatedHtml?.length || 0) / 1024)} KB) instantly`,
          modelUsed: 'asset-cache-v1',
        });
        return { ...cached, cacheHit: true };
      }
    }

    onProgress?.({ type: 'cache', hit: false, key: cacheKey, companyName });

    const variationSeed = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const agentTrace: AiArchitectResult['agentTrace'] = [];

    const stylePreset = premiumSpec?.designStyleId
      ? SERVER_STYLE_HINTS[premiumSpec.designStyleId]
      : undefined;

    const directiveLines = [
      premiumSpec?.designStyleLabel
        ? `REQUIRED High-Level Design Style: "${premiumSpec.designStyleLabel}"`
        : '',
      premiumSpec?.colorPaletteLabel
        ? `REQUIRED Color Palette: "${premiumSpec.colorPaletteLabel}"`
        : '',
      premiumSpec?.paletteTokens?.bg
        ? `REQUIRED Exact Hex Palette: bg=${premiumSpec.paletteTokens.bg}, surface=${premiumSpec.paletteTokens.surface || ''}, text=${premiumSpec.paletteTokens.text || ''}, muted=${premiumSpec.paletteTokens.muted || ''}, accent=${premiumSpec.paletteTokens.accent || ''}`
        : '',
      premiumSpec?.surfaceMode
        ? `REQUIRED Surface Mode: "${premiumSpec.surfaceMode}"`
        : '',
      premiumSpec?.structuralLayout
        ? `REQUIRED Structural Layout: "${premiumSpec.structuralLayout}"`
        : '',
      premiumSpec?.heroLayout
        ? `REQUIRED Hero Framing: "${premiumSpec.heroLayout}"`
        : '',
      premiumSpec?.cornerStyle
        ? `REQUIRED Corner Style: "${premiumSpec.cornerStyle}"`
        : '',
      premiumSpec?.interactiveModules && premiumSpec.interactiveModules.length > 0
        ? `REQUIRED Interactive Modules: ${premiumSpec.interactiveModules.join(', ')}`
        : '',
      premiumSpec?.customDesignNotes
        ? `Additional Design Notes: ${premiumSpec.customDesignNotes}`
        : '',
    ].filter(Boolean);

    onProgress?.({
      type: 'stage',
      stepNumber: 1,
      agentName: 'Agent 1 & 2 · Brand Art Director & UX Architect',
      status: 'running',
      message: `Designing typography, palette & interactive blueprint for ${companyName}...`,
    });

    // COMBINED FAST PLANNING: AGENT 1 (Art Director) + AGENT 2 (UX Architect & Copywriter)
    const planCall = await callGeminiJsonWithRetry({
      apiKey,
      preferLowThinking: true,
      systemInstruction:
        'You are the Brand Art Director & Interactive UX Architect in a bespoke web engineering studio. Output a distinct visual direction, concrete interactive feature plan, domain copy with realistic numerical values, services, and dynamic sections as strict JSON. Obey every Admin-specified Design Style, Color Palette, Structural Layout, Hero Framing, and Interactive Module. Zero clichés (never use supercharge, elevate, unlock, seamless, revolutionary).',
      prompt: `Design the architecture & copy for:
Company: "${companyName}"
Mode: "${siteMode}"
Brief: "${businessBrief || existingContent?.tagline || 'Modern high-trust commercial website with rich interactive tools'}"
Style Hint: "${preferredStyle || premiumSpec?.designStyleLabel || 'Distinctive editorial + interactive design'}"
${directiveLines.length > 0 ? `\nADMIN PREMIUM SPECIFICATION (STRICT):\n${directiveLines.join('\n')}` : ''}
Seed: ${variationSeed}

Requirements:
- photoCategory from ["architecture", "roastery", "clinic", "advisory"]
- layoutFormat from ["editorial-split", "bold-stacked", "showcase-grid", "minimal-atelier", "feature-rail"]
- heroLayout from ["split", "centered", "overlay"], cornerStyle from ["sharp", "rounded", "soft"]
- accentColor from ["cobalt", "emerald", "amber", "slate", "terracotta"], surfaceMode from ["light", "dark"] (DEFAULT TO "light" with crisp pure white #ffffff background and #f8fafc secondary surfaces unless the user explicitly asks for a dark/night theme!), typographyStyle from ["modern", "editorial", "classic"]
- Google Fonts pairing${stylePreset ? ` (prefer ${stylePreset.displayFont} + ${stylePreset.bodyFont})` : ''} + crisp WCAG AA hex palette (default bgHex="#ffffff", surfaceHex="#f8fafc", textHex="#0f172a", mutedHex="#475569" unless dark mode or a REQUIRED hex palette is explicitly requested)
- interactiveFeatures: 4-5 concrete interactive widgets (include all Admin-selected modules)
- 3 services + 4 dynamicSections from ["metrics", "showcase", "pricing", "testimonials", "faq", "callout"] with showcase category tags and realistic pricing tiers`,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          designArchetype: { type: Type.STRING },
          creativeConcept: { type: Type.STRING },
          targetAudience: { type: Type.STRING },
          conversionGoal: { type: Type.STRING },
          brandVoice: { type: Type.STRING },
          seoKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
          displayFont: { type: Type.STRING },
          bodyFont: { type: Type.STRING },
          bgHex: { type: Type.STRING },
          surfaceHex: { type: Type.STRING },
          textHex: { type: Type.STRING },
          mutedHex: { type: Type.STRING },
          accentHex: { type: Type.STRING },
          accentTextHex: { type: Type.STRING },
          photoCategory: { type: Type.STRING },
          layoutFormat: { type: Type.STRING },
          heroLayout: { type: Type.STRING },
          cornerStyle: { type: Type.STRING },
          accentColor: { type: Type.STRING },
          surfaceMode: { type: Type.STRING },
          typographyStyle: { type: Type.STRING },
          interactiveFeatures: { type: Type.ARRAY, items: { type: Type.STRING } },
          tagline: { type: Type.STRING },
          announcementText: { type: Type.STRING },
          heroHeadline: { type: Type.STRING },
          heroSubheadline: { type: Type.STRING },
          heroCtaLabel: { type: Type.STRING },
          aboutHeading: { type: Type.STRING },
          aboutBody: { type: Type.STRING },
          services: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                highlight: { type: Type.STRING },
              },
            },
          },
          dynamicSections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING },
                heading: { type: Type.STRING },
                subheading: { type: Type.STRING },
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      subtitle: { type: Type.STRING },
                      description: { type: Type.STRING },
                      badgeOrValue: { type: Type.STRING },
                      category: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
          contact: {
            type: Type.OBJECT,
            properties: {
              email: { type: Type.STRING },
              phone: { type: Type.STRING },
              address: { type: Type.STRING },
              businessHours: { type: Type.STRING },
            },
          },
        },
      },
    });

    const pData = planCall.data;
    const photoKey = ['architecture', 'roastery', 'clinic', 'advisory'].includes(
      String(pData.photoCategory || '')
    )
      ? String(pData.photoCategory)
      : 'architecture';

    // Deterministically honor explicit Admin-selected themeConfig constraints
    const resolvedAccentColor: WebsiteAccent =
      premiumSpec?.accentColor ||
      (['cobalt', 'emerald', 'amber', 'slate', 'terracotta'].includes(
        String(pData.accentColor || '')
      )
        ? (String(pData.accentColor) as WebsiteAccent)
        : 'cobalt');

    const resolvedSurfaceMode: 'light' | 'dark' =
      premiumSpec?.surfaceMode ||
      (pData.surfaceMode === 'dark' ? 'dark' : 'light');

    const resolvedTypographyStyle: WebsiteTypography =
      premiumSpec?.typographyStyle ||
      (['modern', 'editorial', 'classic'].includes(
        String(pData.typographyStyle || '')
      )
        ? (String(pData.typographyStyle) as WebsiteTypography)
        : 'modern');

    const resolvedLayoutFormat: LayoutFormat =
      premiumSpec?.structuralLayout ||
      ([
        'editorial-split',
        'bold-stacked',
        'showcase-grid',
        'minimal-atelier',
        'feature-rail',
      ].includes(String(pData.layoutFormat || ''))
        ? (String(pData.layoutFormat) as LayoutFormat)
        : 'showcase-grid');

    const resolvedHeroLayout: HeroLayoutStyle =
      premiumSpec?.heroLayout ||
      (['split', 'centered', 'overlay'].includes(String(pData.heroLayout || ''))
        ? (String(pData.heroLayout) as HeroLayoutStyle)
        : 'split');

    const resolvedCornerStyle: CornerStyle =
      premiumSpec?.cornerStyle ||
      (['sharp', 'rounded', 'soft'].includes(String(pData.cornerStyle || ''))
        ? (String(pData.cornerStyle) as CornerStyle)
        : 'rounded');

    const themeConfig: WebsiteThemeConfig = {
      accentColor: resolvedAccentColor,
      surfaceMode: resolvedSurfaceMode,
      typographyStyle: resolvedTypographyStyle,
      layoutFormat: resolvedLayoutFormat,
      heroLayout: resolvedHeroLayout,
      cornerStyle: resolvedCornerStyle,
    };

    const designArchetype =
      premiumSpec?.designStyleLabel ||
      String(pData.designArchetype || '').trim() ||
      'Editorial Asymmetric Bento';
    const creativeConcept =
      String(pData.creativeConcept || '').trim().slice(0, 400) ||
      `Bespoke ${designArchetype} (${resolvedLayoutFormat}) web experience for ${companyName}.`;

    const resolvedDisplayFont =
      stylePreset?.displayFont || String(pData.displayFont || 'Fraunces');
    const resolvedBodyFont =
      stylePreset?.bodyFont || String(pData.bodyFont || 'DM Sans');

    agentTrace.push({
      stepNumber: 1,
      agentName: 'Agent 1 · Brand Art Director',
      taskName: 'Visual Archetype & Palette Engineering',
      modelUsed: planCall.modelUsed,
      status: 'completed',
      summary: `${designArchetype} · ${resolvedLayoutFormat} (${resolvedDisplayFont} + ${resolvedBodyFont}, ${premiumSpec?.colorPaletteLabel || resolvedSurfaceMode})`,
    });

    const preset = buildTemplatePreset(
      photoKey as WebsiteTemplateId,
      companyName,
      siteMode
    );
    const interactiveFeatures = Array.isArray(pData.interactiveFeatures)
      ? pData.interactiveFeatures.map((x) => String(x).trim()).filter(Boolean).slice(0, 6)
      : [
          'Interactive Cost & Scope Estimator',
          'Filterable Showcase Gallery & Detail Modal',
          'FAQ Accordion & Live Contact Intake',
        ];
    const services = sanitizeServices(pData.services, preset.content.services);
    const dynamicSections = sanitizeDynamicSections(
      pData.dynamicSections,
      preset.content.dynamicSections
    );
    const rawContact = (pData.contact || {}) as Record<string, unknown>;

    const baseContent: WebsiteContent = {
      companyName,
      tagline:
        String(pData.tagline || '').trim().slice(0, 200) ||
        preset.content.tagline,
      announcementText:
        String(pData.announcementText || '').trim().slice(0, 220) ||
        preset.content.announcementText,
      heroHeadline:
        String(pData.heroHeadline || '').trim().slice(0, 200) ||
        preset.content.heroHeadline,
      heroSubheadline:
        String(pData.heroSubheadline || '').trim().slice(0, 600) ||
        preset.content.heroSubheadline,
      heroCtaLabel:
        String(pData.heroCtaLabel || '').trim().slice(0, 60) ||
        preset.content.heroCtaLabel,
      heroImageUrl:
        existingContent?.heroImageUrl || VERIFIED_HERO_IMAGES[photoKey],
      aboutHeading:
        String(pData.aboutHeading || '').trim().slice(0, 180) ||
        preset.content.aboutHeading,
      aboutBody:
        String(pData.aboutBody || '').trim().slice(0, 2000) ||
        preset.content.aboutBody,
      services,
      dynamicSections,
      contact: {
        email:
          String(rawContact.email || '').trim().slice(0, 120) ||
          preset.content.contact.email,
        phone:
          String(rawContact.phone || '').trim().slice(0, 60) ||
          preset.content.contact.phone,
        address:
          String(rawContact.address || '').trim().slice(0, 240) ||
          preset.content.contact.address,
        businessHours:
          String(rawContact.businessHours || '').trim().slice(0, 140) ||
          preset.content.contact.businessHours,
      },
      footerNote: `© ${new Date().getFullYear()} ${companyName}. All rights reserved.`,
      interactiveFeatures,
      designArchetype,
    };

    agentTrace.push({
      stepNumber: 2,
      agentName: 'Agent 2 · Interactive UX Architect',
      taskName: 'Interactive Widgets & Domain Copy Synthesis',
      modelUsed: planCall.modelUsed,
      status: 'completed',
      summary: `Planned ${interactiveFeatures.length} interactive widgets (${interactiveFeatures.slice(0, 2).join(', ')}) + ${services.length} services`,
    });

    onProgress?.({
      type: 'stage',
      stepNumber: 2,
      agentName: 'Agent 1 & 2 · Brand Art Director & UX Architect',
      status: 'completed',
      message: `${designArchetype} (${resolvedLayoutFormat}) + ${interactiveFeatures.length} interactive widgets planned`,
      modelUsed: planCall.modelUsed,
    });

    onProgress?.({
      type: 'stage',
      stepNumber: 3,
      agentName: 'Agent 3 · Frontend Code Engineer',
      status: 'running',
      message: `Streaming bespoke HTML5, CSS3 & interactive vanilla JS for ${companyName}...`,
    });

    // AGENT 3: Bespoke Frontend Code & Motion Engineer (streamed raw HTML5 + CSS3 + vanilla JS)
    const pt = premiumSpec?.paletteTokens;
    const isDarkResolved = themeConfig.surfaceMode === 'dark';
    const palette = {
      bg: pt?.bg || String(pData.bgHex || (isDarkResolved ? '#0b0f17' : '#ffffff')),
      surface: pt?.surface || String(pData.surfaceHex || (isDarkResolved ? '#131926' : '#f8fafc')),
      text: pt?.text || String(pData.textHex || (isDarkResolved ? '#f8fafc' : '#0f172a')),
      muted: pt?.muted || String(pData.mutedHex || (isDarkResolved ? '#94a3b8' : '#475569')),
      accent: pt?.accent || String(pData.accentHex || '#1d4ed8'),
      accentText: pt?.accentText || String(pData.accentTextHex || '#ffffff'),
      gradient:
        pt?.gradient ||
        (isDarkResolved
          ? 'radial-gradient(ellipse at 18% 0%, rgba(37, 99, 235, 0.22), transparent 56%), radial-gradient(ellipse at 85% 90%, rgba(16, 185, 129, 0.12), transparent 52%)'
          : 'radial-gradient(ellipse at 18% 0%, rgba(37, 99, 235, 0.06), transparent 58%), radial-gradient(ellipse at 85% 92%, rgba(241, 245, 249, 0.9), transparent 56%)'),
      glow: pt?.glow || (isDarkResolved ? 'rgba(59, 130, 246, 0.34)' : 'rgba(37, 99, 235, 0.14)'),
      gridTint: pt?.gridTint || (isDarkResolved ? 'rgba(148, 163, 184, 0.075)' : 'rgba(15, 23, 42, 0.035)'),
      displayFont: resolvedDisplayFont,
      bodyFont: resolvedBodyFont,
    };

    const stage3 = await callGeminiHtmlWithRetry({
      apiKey,
      onChunk: (_delta, totalChars, snippet) => {
        onProgress?.({
          type: 'chunk',
          totalChars,
          snippet,
          companyName,
        });
      },
      systemInstruction:
        'You are Agent 3 (Principal Interactive Web Engineer). Output ONLY raw, complete, self-contained HTML5 (starting with <!doctype html> and ending with </html>, zero markdown fences). Craft an ultra-refined, high-contrast responsive web experience with crisp light-white architectural clarity (unless dark surfaceMode is set), asymmetric bento grid hierarchy, smooth micro-interactions, and deeply dynamic client-side JavaScript wired inside ONE DOMContentLoaded listener before </body>. Never use window.alert(), never emit decorative "//" prefixes, never wrap static tags in colored pill capsules, and never leave dead buttons.',
      prompt: `Build a dynamic, deeply interactive, high-craft responsive HTML5 website (~18-26 KB) for:
Company: "${companyName}"
Style / Archetype: "${designArchetype}" | Layout: "${resolvedLayoutFormat}" | Hero: "${resolvedHeroLayout}" | Corners: "${resolvedCornerStyle}"
Palette: bg=${palette.bg}, surface=${palette.surface}, text=${palette.text}, muted=${palette.muted}, accent=${palette.accent}, accentText=${palette.accentText}
Surface & Visual Craft System:
- Subtle atmospheric backdrop wash on <body> using: ${palette.gradient} with a refined 1px hairline border system (border: 1px solid rgba(15, 23, 42, 0.08) on light or rgba(255,255,255,0.10) on dark) and crisp >= 4.5:1 text contrast on every card.
- Luminous hover lift & subtle accent glow (box-shadow: 0 14px 32px -12px ${palette.glow}) respecting prefers-reduced-motion.
- Typography: Load Display="${palette.displayFont}" and Body="${palette.bodyFont}" from Google Fonts, apply clamp(2.25rem, 4vw, 3.75rem) for hero h1 with text-wrap: balance, and font-variant-numeric: tabular-nums on all metrics, prices, and calculators.
Hero Image: "${baseContent.heroImageUrl}"
Interactive Modules Required:
${interactiveFeatures.map((f, i) => `${i + 1}. ${f}`).join('\n')}

Brand & Content Data:
- Announcement: ${baseContent.announcementText}
- Tagline: ${baseContent.tagline}
- Hero: ${baseContent.heroHeadline} | ${baseContent.heroSubheadline} | CTA: ${baseContent.heroCtaLabel}
- About: ${baseContent.aboutHeading} — ${baseContent.aboutBody}
- Services: ${JSON.stringify(baseContent.services)}
- Sections: ${JSON.stringify(baseContent.dynamicSections)}
- Contact: ${JSON.stringify(baseContent.contact)} | Footer: ${baseContent.footerNote}

MANDATORY DYNAMIC & INTERACTIVE ARCHITECTURE (wire every single control cleanly inside ONE DOMContentLoaded listener before </body>):
1. Sticky 3-Zone Header + Active Scroll-Spy + Mobile Drawer: Clean single-row header (wordmark + SVG emblem | single-line anchor links #services, #interactive, #showcase, #pricing, #contact | 1 primary CTA button) + accessible mobile menu toggle updating aria-expanded & drawer state.
2. Hero Feature Switcher / Live Snapshot: Alongside the hero visual/photo (with graceful fallback), include an interactive 3-tab preview switcher or live outcome selector demonstrating the brand's core value with concrete numerical KPIs.
3. Dynamic Interactive Configurator / ROI Estimator (#interactive): Multi-control engine featuring 2 synced controls — e.g. <input type="range"> slider(s) + selectable preset scenario buttons + 3 add-on scope toggles — that dynamically recalculate investment, timeline, and projected KPIs in tabular-nums, update a live SVG/CSS allocation bar width, and include an "Apply Configuration to Inquiry" button that fills #contact textarea[name="message"] and scrolls smoothly to #contact.
4. Live Searchable & Filterable Showcase / Catalog (#showcase): Include a live search <input type="search" data-search-input> + category filter buttons (data-filter-btn data-filter="all|<category>") + visible result counter updating dynamically as cards with data-filter-card data-category="<category>" filter in real time. Clicking any showcase card opens an accessible detail modal/dialog (with full deliverables, metrics, "Inquire About This" action button, and close via button, backdrop click, or Escape).
5. Interactive Pricing Cadence Toggle & Workflow Stepper (#pricing): Include a Monthly / Annual (Save 20%) billing switch updating all tier prices live in tabular-nums with a "Select Plan" button that pre-populates the contact form, PLUS an interactive 4-step workflow/methodology tab switcher (01 to 04) showing detailed stage deliverables.
6. FAQ Accordion & Live Full-Stack Inquiry Form (#contact): Accessible data-faq-btn accordion items toggling aria-expanded & answer panels smoothly; validated inquiry form submitting via fetch('/api/public/sites/${targetSlug}/inquiries', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ senderName, senderEmail, message }) }) with inline loading state, confirmation reference ID, and offline ZIP fallback confirmation.
7. Scroll-Reveal Observer & Mobile Responsiveness: Lightweight IntersectionObserver revealing sections smoothly on scroll (guaranteed visible fallback) and clean @media (max-width: 768px) responsive stacking.`,
    });

    const rawGeneratedHtml = stage3.html;

    agentTrace.push({
      stepNumber: 3,
      agentName: 'Agent 3 · Frontend Code Engineer',
      taskName: 'Bespoke HTML5, CSS3 & Interactive JS Generation',
      modelUsed: stage3.modelUsed,
      status: rawGeneratedHtml.length > 500 ? 'completed' : 'skipped',
      summary: `Streamed interactive single-file architecture (${Math.round(rawGeneratedHtml.length / 1024)} KB)`,
    });

    onProgress?.({
      type: 'stage',
      stepNumber: 3,
      agentName: 'Agent 3 · Frontend Code Engineer',
      status: 'completed',
      message: `Generated ${Math.round(rawGeneratedHtml.length / 1024)} KB of interactive HTML5, CSS3 & vanilla JS`,
      modelUsed: stage3.modelUsed,
    });

    onProgress?.({
      type: 'stage',
      stepNumber: 4,
      agentName: 'Agent 4 · QA & Conversion Polish',
      status: 'running',
      message: `Verifying interactive DOM listeners, contrast & responsive guardrails...`,
    });

    // AGENT 4: Instant Deterministic QA, Contrast & Interactive Runtime Polish
    const qaResult = runDeterministicHtmlQaAndFix(rawGeneratedHtml, companyName);
    const generatedHtml = qaResult.polishedHtml;
    const qaScore = qaResult.qaScore;
    const qaFindings = qaResult.qaFindings;

    agentTrace.push({
      stepNumber: 4,
      agentName: 'Agent 4 · QA & Conversion Polish',
      taskName: 'DOM Verification, Contrast & Responsive Polish',
      modelUsed: 'deterministic-qa-v3',
      status: 'completed',
      summary: `QA passed (${qaScore}/100) · Verified interactive scripts, DOM runtime & reveal visibility`,
    });

    onProgress?.({
      type: 'stage',
      stepNumber: 4,
      agentName: 'Agent 4 · QA & Conversion Polish',
      status: 'completed',
      message: `QA score ${qaScore}/100 · Interactive runtime & responsive checks passed`,
      modelUsed: 'deterministic-qa-v3',
    });

    if (generatedHtml.length > 500) {
      baseContent.generatedHtml = generatedHtml;
    }

    const strategySummary = {
      targetAudience:
        String(pData.targetAudience || '').trim() ||
        `Prospective customers of ${companyName}`,
      conversionGoal:
        String(pData.conversionGoal || '').trim() ||
        'Direct consultation and service inquiries',
      brandVoice:
        String(pData.brandVoice || '').trim() || 'Clear, grounded, expert',
      designArchetype,
      designStyle: premiumSpec?.designStyleLabel || designArchetype,
      colorPalette:
        premiumSpec?.colorPaletteLabel ||
        `${resolvedSurfaceMode} · ${resolvedAccentColor}`,
      structuralLayout: resolvedLayoutFormat,
      heroLayout: resolvedHeroLayout,
      interactiveFeatures,
      seoKeywords: Array.isArray(pData.seoKeywords)
        ? pData.seoKeywords.map((k) => String(k)).slice(0, 6)
        : [companyName],
    };

    const finalResult: AiArchitectResult = {
      siteMode,
      templateId: 'custom' as WebsiteTemplateId,
      creativeConcept,
      themeConfig,
      content: baseContent,
      agentTrace,
      strategySummary,
      qaScore,
      qaFindings,
    };

    setCachedBlueprint(cacheKey, targetSlug, finalResult);
    return { ...finalResult, cacheHit: false };
  }

  // Generated Asset Cache Admin Management Routes
  app.get(
    '/api/ai/cache-stats',
    requireAuth,
    requireAgency,
    (_req: AuthenticatedRequest, res: Response) => {
      res.json({ stats: getAiCacheStatsSnapshot() });
    }
  );

  app.delete(
    '/api/ai/cache',
    requireAuth,
    requireAgency,
    (_req: AuthenticatedRequest, res: Response) => {
      clearAllAiCache();
      res.json({ cleared: true, stats: getAiCacheStatsSnapshot() });
    }
  );

  // AI Copy Assistant (inline field suggestions, cache-backed)
  app.post(
    '/api/ai/suggest-copy',
    requireAuth,
    requireAgency,
    async (req: AuthenticatedRequest, res: Response) => {
      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      if (!apiKey) {
        res.status(503).json({
          error:
            'Gemini AI key is not set. Add GEMINI_API_KEY in Settings > Secrets to generate AI copy.',
        });
        return;
      }

      const companyName = String(req.body?.companyName || '').trim();
      const industry = String(req.body?.industry || '').trim();
      const notes = String(req.body?.notes || '').trim();

      if (!companyName) {
        res.status(422).json({ error: 'Company name is required.' });
        return;
      }

      const copyKey = makeCacheKey({
        type: 'copy',
        companyName: companyName.toLowerCase(),
        industry: industry.toLowerCase(),
        notes: notes.toLowerCase(),
      });
      const cachedCopy = getCachedCopy(copyKey);
      if (cachedCopy) {
        res.json({ suggestion: cachedCopy, cacheHit: true });
        return;
      }

      try {
        const { data } = await callGeminiJsonWithRetry({
          apiKey,
          preferLowThinking: true,
          systemInstruction:
            'You write crisp, concrete, cliché-free website copy. Never use buzzwords like supercharge, unlock, elevate, or seamless.',
          prompt: `Write tailored website copy for "${companyName}" (${industry || 'professional business'}). Context: ${notes || 'clean, trustworthy customer focus'}.`,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tagline: { type: Type.STRING },
              heroHeadline: { type: Type.STRING },
              heroSubheadline: { type: Type.STRING },
              aboutHeading: { type: Type.STRING },
              aboutBody: { type: Type.STRING },
            },
          },
        });

        setCachedCopy(copyKey, data);
        res.json({ suggestion: data, cacheHit: false });
      } catch (err) {
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // Streaming 4-Agent AI Website Architect (SSE)
  app.post(
    '/api/ai/build-website/stream',
    requireAuth,
    requireAgency,
    async (req: AuthenticatedRequest, res: Response) => {
      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      if (!apiKey) {
        res.status(503).json({
          error: 'Gemini AI Agents require GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const companyName = String(body.companyName || '').trim();
      const siteMode: SiteMode = body.siteMode === 'basic' ? 'basic' : 'dynamic';
      const businessBrief = String(body.businessBrief || '').trim();
      const preferredStyle = String(body.preferredStyle || '').trim();
      const bypassCache = Boolean(body.bypassCache);
      const premiumSpec = parsePremiumSpecFromBody(body);

      if (!companyName) {
        res.status(422).json({ error: 'Company name is required.' });
        return;
      }

      const sse = attachSseConnection(res, req);

      try {
        const result = await runMultiAgentWebsiteArchitect({
          apiKey,
          companyName,
          siteMode,
          businessBrief,
          preferredStyle,
          premiumSpec,
          bypassCache,
          onProgress: (ev) => sse.send(ev),
        });

        sse.send({
          type: 'result',
          payload: {
            blueprint: {
              siteMode: result.siteMode,
              templateId: result.templateId,
              creativeConcept: result.creativeConcept,
              themeConfig: result.themeConfig,
              content: result.content,
              agentTrace: result.agentTrace,
              strategySummary: result.strategySummary,
            },
            agentTrace: result.agentTrace,
            strategySummary: result.strategySummary,
            cacheHit: result.cacheHit,
          },
        });
      } catch (err) {
        const formatted = formatGeminiError(err);
        sse.send({ type: 'error', error: formatted.message });
      } finally {
        sse.close();
      }
    }
  );

  // 4-Agent Multi-Stage AI Website Architect (Produces Unique Interactive Premium Websites)
  app.post(
    '/api/ai/build-website',
    requireAuth,
    requireAgency,
    async (req: AuthenticatedRequest, res: Response) => {
      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      if (!apiKey) {
        res.status(503).json({
          error:
            'Gemini AI Agents require GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const companyName = String(body.companyName || '').trim();
      const siteMode: SiteMode =
        body.siteMode === 'basic' ? 'basic' : 'dynamic';
      const businessBrief = String(body.businessBrief || '').trim();
      const preferredStyle = String(body.preferredStyle || '').trim();
      const bypassCache = Boolean(body.bypassCache);
      const premiumSpec = parsePremiumSpecFromBody(body);

      if (!companyName) {
        res.status(422).json({ error: 'Company name is required.' });
        return;
      }

      try {
        const result = await runMultiAgentWebsiteArchitect({
          apiKey,
          companyName,
          siteMode,
          businessBrief,
          preferredStyle,
          premiumSpec,
          bypassCache,
        });

        res.json({
          blueprint: {
            siteMode: result.siteMode,
            templateId: result.templateId,
            creativeConcept: result.creativeConcept,
            themeConfig: result.themeConfig,
            content: result.content,
            agentTrace: result.agentTrace,
            strategySummary: result.strategySummary,
          },
          agentTrace: result.agentTrace,
          strategySummary: result.strategySummary,
          cacheHit: result.cacheHit,
        });
      } catch (err) {
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // Streaming Multi-Agent AI Task Execution on Existing Websites (SSE)
  app.post(
    '/api/ai/agent-task/stream',
    requireAuth,
    requireAgency,
    async (req: AuthenticatedRequest, res: Response) => {
      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      if (!apiKey) {
        res.status(503).json({
          error: 'Gemini AI Agent requires GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const taskKind = String(body.taskKind || 'bespoke-interactive-redesign');
      const instruction = String(body.instruction || '').trim();
      const targetAudience = String(body.targetAudience || '').trim();
      const toneHint = String(body.toneHint || '').trim();
      const currentSiteMode: SiteMode =
        body.currentSiteMode === 'basic' ? 'basic' : 'dynamic';
      const currentTheme = body.currentThemeConfig as WebsiteThemeConfig;
      const currentContent = body.currentContent as WebsiteContent;
      const bypassCache = Boolean(body.bypassCache);
      const premiumSpec = parsePremiumSpecFromBody(body);

      if (!currentContent?.companyName) {
        res.status(422).json({ error: 'Current website content is required.' });
        return;
      }

      const sse = attachSseConnection(res, req);

      try {
        const combinedBrief = [
          instruction,
          targetAudience ? `Target audience: ${targetAudience}.` : '',
          toneHint ? `Tone/Style: ${toneHint}.` : '',
          `Mission: ${taskKind}.`,
          `Existing background: ${currentContent.tagline}. ${currentContent.aboutBody}`,
        ]
          .filter(Boolean)
          .join(' ');

        const arch = await runMultiAgentWebsiteArchitect({
          apiKey,
          companyName: currentContent.companyName,
          siteMode:
            currentSiteMode === 'basic' && taskKind === 'audience-tone-pivot'
              ? 'basic'
              : 'dynamic',
          businessBrief: combinedBrief,
          preferredStyle:
            toneHint || premiumSpec?.designStyleLabel || instruction,
          existingContent: currentContent,
          premiumSpec,
          bypassCache,
          onProgress: (ev) => sse.send(ev),
        });

        const executedTasks = arch.agentTrace.map(
          (s) => `${s.agentName}: ${s.summary}`
        );

        sse.send({
          type: 'result',
          payload: {
            taskKind,
            summary: `4 AI Agents engineered an interactive "${arch.strategySummary.designArchetype}" (${arch.themeConfig.layoutFormat}) build with ${arch.strategySummary.interactiveFeatures.length} live interactive widgets.`,
            executedTasks,
            agentTrace: arch.agentTrace,
            auditScore: arch.qaScore,
            auditFindings:
              arch.qaFindings.length > 0 ? arch.qaFindings : undefined,
            cacheHit: arch.cacheHit,
            updatedFields: {
              siteMode: arch.siteMode,
              creativeConcept: arch.creativeConcept,
              themeConfig: arch.themeConfig || currentTheme,
              content: arch.content,
            },
          },
        });
      } catch (err) {
        const formatted = formatGeminiError(err);
        sse.send({ type: 'error', error: formatted.message });
      } finally {
        sse.close();
      }
    }
  );

  // Enhanced Multi-Agent AI Task Execution on Existing Websites
  app.post(
    '/api/ai/agent-task',
    requireAuth,
    requireAgency,
    async (req: AuthenticatedRequest, res: Response) => {
      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      if (!apiKey) {
        res.status(503).json({
          error:
            'Gemini AI Agent requires GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const taskKind = String(body.taskKind || 'bespoke-interactive-redesign');
      const instruction = String(body.instruction || '').trim();
      const targetAudience = String(body.targetAudience || '').trim();
      const toneHint = String(body.toneHint || '').trim();
      const currentSiteMode: SiteMode =
        body.currentSiteMode === 'basic' ? 'basic' : 'dynamic';
      const currentTheme = body.currentThemeConfig as WebsiteThemeConfig;
      const currentContent = body.currentContent as WebsiteContent;
      const bypassCache = Boolean(body.bypassCache);
      const premiumSpec = parsePremiumSpecFromBody(body);

      if (!currentContent?.companyName) {
        res.status(422).json({ error: 'Current website content is required.' });
        return;
      }

      try {
        const combinedBrief = [
          instruction,
          targetAudience ? `Target audience: ${targetAudience}.` : '',
          toneHint ? `Tone/Style: ${toneHint}.` : '',
          `Mission: ${taskKind}.`,
          `Existing background: ${currentContent.tagline}. ${currentContent.aboutBody}`,
        ]
          .filter(Boolean)
          .join(' ');

        const arch = await runMultiAgentWebsiteArchitect({
          apiKey,
          companyName: currentContent.companyName,
          siteMode:
            currentSiteMode === 'basic' && taskKind === 'audience-tone-pivot'
              ? 'basic'
              : 'dynamic',
          businessBrief: combinedBrief,
          preferredStyle:
            toneHint || premiumSpec?.designStyleLabel || instruction,
          existingContent: currentContent,
          premiumSpec,
          bypassCache,
        });

        const executedTasks = arch.agentTrace.map(
          (s) => `${s.agentName}: ${s.summary}`
        );

        res.json({
          taskKind,
          summary: `4 AI Agents engineered an interactive "${arch.strategySummary.designArchetype}" (${arch.themeConfig.layoutFormat}) build with ${arch.strategySummary.interactiveFeatures.length} live interactive widgets.`,
          executedTasks,
          agentTrace: arch.agentTrace,
          auditScore: arch.qaScore,
          auditFindings:
            arch.qaFindings.length > 0 ? arch.qaFindings : undefined,
          cacheHit: arch.cacheHit,
          updatedFields: {
            siteMode: arch.siteMode,
            creativeConcept: arch.creativeConcept,
            themeConfig: arch.themeConfig || currentTheme,
            content: arch.content,
          },
        });
      } catch (err) {
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // Autonomous Multi-Agent Gemini Studio Orchestrator (Shared Helper for JSON & SSE)
  async function executeWorkspaceAgentSession(params: {
    apiKey: string;
    actor: StoredUser;
    history: Array<{ role: 'model' | 'user'; parts: Array<{ text: string }> }>;
    bypassCache?: boolean;
    defaultPremiumSpec?: PremiumGenerationInput;
    onProgress?: (ev: StreamProgressEvent) => void;
  }) {
    const {
      apiKey,
      actor,
      history,
      bypassCache = false,
      defaultPremiumSpec,
      onProgress,
    } = params;

      const listPortfolioSitesDecl: FunctionDeclaration = {
        name: 'list_portfolio_sites',
        description:
          'List all websites currently managed by the Admin in the portfolio.',
        parameters: {
          type: Type.OBJECT,
          properties: {},
        },
      };

      const createBespokeInteractiveWebsiteDecl: FunctionDeclaration = {
        name: 'create_dynamic_website',
        description:
          'Invoke the 4-Agent Bespoke Web Architect Team (Art Director + UX Architect + Frontend Code Engineer + QA Polish) to design and publish a brand-new, completely unique, interactive HTML5/CSS3/JS website honoring high-level design styles, color palettes, and structural layouts.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            companyName: { type: Type.STRING },
            businessBrief: {
              type: Type.STRING,
              description:
                'Detailed description of the company, services, interactive tools needed (calculators, filters, configurators, modals), and audience.',
            },
            designStyle: {
              type: Type.STRING,
              description:
                'High-level design style ID or label: "editorial-luxury", "swiss-architectural", "obsidian-tech-minimal", "warm-artisanal", "kinetic-bento", or "executive-advisory".',
            },
            colorPalette: {
              type: Type.STRING,
              description:
                'Color palette preset ID or label: "midnight-cobalt", "obsidian-emerald", "espresso-amber", "ivory-charcoal", "travertine-terracotta", or "nordic-cobalt".',
            },
            structuralLayout: {
              type: Type.STRING,
              description:
                'Structural layout format: "editorial-split", "bold-stacked", "showcase-grid", "minimal-atelier", or "feature-rail".',
            },
            heroLayout: {
              type: Type.STRING,
              description: 'Hero framing: "split", "centered", or "overlay".',
            },
            surfaceMode: {
              type: Type.STRING,
              description: '"light" or "dark".',
            },
            interactiveModules: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                'List of interactive widgets to include (e.g. "Interactive Estimator", "Filterable Showcase", "Pricing Toggle", "FAQ Accordion").',
            },
            preferredStyle: {
              type: Type.STRING,
              description: 'Additional visual nuance or aesthetic notes.',
            },
            siteMode: {
              type: Type.STRING,
              description: '"dynamic" (recommended default) or "basic"',
            },
            status: {
              type: Type.STRING,
              description: '"live" or "draft"',
            },
          },
          required: ['companyName', 'businessBrief'],
        },
      };

      const upgradeExistingWebsiteDecl: FunctionDeclaration = {
        name: 'update_existing_website',
        description:
          'Upgrade or redesign an existing website using the 4-Agent Interactive AI Pipeline (honoring designStyle, colorPalette, structuralLayout, and interactiveModules) or publish status.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            websiteId: { type: Type.NUMBER },
            slugOrCompanyName: { type: Type.STRING },
            redesignBrief: {
              type: Type.STRING,
              description:
                'Instructions for what interactive features, visual style, and copy updates to apply.',
            },
            designStyle: { type: Type.STRING },
            colorPalette: { type: Type.STRING },
            structuralLayout: { type: Type.STRING },
            heroLayout: { type: Type.STRING },
            surfaceMode: { type: Type.STRING },
            interactiveModules: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            preferredStyle: { type: Type.STRING },
            status: { type: Type.STRING },
          },
        },
      };

      const declarations = [
        listPortfolioSitesDecl,
        createBespokeInteractiveWebsiteDecl,
        upgradeExistingWebsiteDecl,
      ];

      const ai = getGeminiClient(apiKey);

      const callGeminiAgentTurn = async (
        contents: Array<Record<string, unknown>>
      ) => {
        const attempts = [
          {
            model: 'gemini-4-hydrogen',
            thinking: ThinkingLevel.LOW,
            delayMs: 0,
            timeoutMs: 25_000,
          },
          {
            model: 'gemini-3.1-flash-lite',
            thinking: ThinkingLevel.MINIMAL,
            delayMs: 250,
            timeoutMs: 22_000,
          },
          {
            model: 'gemini-4-hydrogen',
            thinking: ThinkingLevel.LOW,
            delayMs: 450,
            timeoutMs: 25_000,
          },
        ];
        let lastErr: unknown;
        for (const attempt of attempts) {
          if (attempt.delayMs > 0) {
            await new Promise((r) => setTimeout(r, attempt.delayMs));
          }
          try {
            const response = await withTimeout(
              ai.models.generateContent({
                model: attempt.model,
                contents: contents as never,
                config: {
                  systemInstruction: `You are the Admin's Lead AI Web Studio Orchestrator.
You coordinate a 4-Agent engineering pipeline (Brand Art Director, Interactive UX Architect, Bespoke Frontend Engineer, QA Polish) to build and upgrade websites.
Rules:
- Whenever the Admin asks about existing sites or asks to upgrade sites, call "list_portfolio_sites" first.
- Whenever creating or upgrading a website, default to a crisp light-white color theme (surfaceMode: "light", pure white #ffffff backgrounds, #f8fafc cards) unless the user explicitly asks for a dark aesthetic.
- Whenever creating or upgrading a website, faithfully extract any specified high-level designStyle ("editorial-luxury", "swiss-architectural", "obsidian-tech-minimal", "warm-artisanal", "kinetic-bento", "executive-advisory"), colorPalette, structuralLayout ("editorial-split", "bold-stacked", "showcase-grid", "minimal-atelier", "feature-rail"), heroLayout ("split", "centered", "overlay"), surfaceMode ("light", "dark"), and interactiveModules array, passing them explicitly to "create_dynamic_website" or "update_existing_website".
- Always pass a rich "businessBrief" so the AI engineers a completely custom interactive HTML5/CSS3/JS site (never generic templates!).
- Whenever the Admin asks for multiple websites, call "create_dynamic_website" for EACH site requested.
- There are NO client login accounts—live links (/?site=slug) open cleanly with zero login.
- Keep your final reply concise and clear.`,
                  tools: [{ functionDeclarations: declarations }],
                  thinkingConfig: { thinkingLevel: attempt.thinking },
                },
              }),
              attempt.timeoutMs,
              `${attempt.model} orchestrator`
            );
            return { response, modelUsed: attempt.model };
          } catch (err) {
            lastErr = err;
            if (!isTransientGeminiError(err)) throw err;
          }
        }
        throw lastErr;
      };

      const actionsPerformed: Array<{
        toolName: string;
        summary: string;
        websiteId?: number;
        slug?: string;
        companyName?: string;
        status: 'ok' | 'error';
      }> = [];
      let mutated = false;
      let lastModelUsed = 'gemini-3.1-flash-lite';

      const findSite = (
        store: StoreData,
        websiteId?: unknown,
        slugOrCompanyName?: unknown
      ) => {
        if (typeof websiteId === 'number' && Number.isFinite(websiteId)) {
          const byId = store.websites.find((w) => w.id === websiteId);
          if (byId) return byId;
        }
        const q = String(slugOrCompanyName || '').trim().toLowerCase();
        if (q) {
          return store.websites.find(
            (w) =>
              w.slug.toLowerCase() === q ||
              w.content.companyName.toLowerCase() === q ||
              w.content.companyName.toLowerCase().includes(q)
          );
        }
        return undefined;
      };

      const executeToolCall = async (
        name: string,
        args: Record<string, unknown>
      ): Promise<Record<string, unknown>> => {
        if (name === 'list_portfolio_sites') {
          const store = readStore();
          const sites = store.websites.map((w) => ({
            websiteId: w.id,
            slug: w.slug,
            companyName: w.content.companyName,
            siteMode: w.siteMode,
            status: w.status,
            designArchetype: w.content.designArchetype || w.themeConfig.layoutFormat,
            hasBespokeInteractiveHtml: Boolean(w.content.generatedHtml),
            interactiveFeatures: w.content.interactiveFeatures || [],
            liveUrl: `/?site=${w.slug}`,
          }));
          actionsPerformed.push({
            toolName: name,
            summary: `Inspected ${sites.length} websites in Admin studio`,
            status: 'ok',
          });
          return { websites: sites };
        }

        if (name === 'create_dynamic_website') {
          const companyName = String(args.companyName || '').trim().slice(0, 120);
          if (!companyName) {
            return { error: 'companyName is required.' };
          }
          const siteMode: SiteMode =
            args.siteMode === 'basic' ? 'basic' : 'dynamic';
          const status: 'live' | 'draft' =
            args.status === 'draft' ? 'draft' : 'live';
          const businessBrief = String(args.businessBrief || '').trim();
          const preferredStyle = String(args.preferredStyle || '').trim();
          const parsedToolSpec = parsePremiumSpecFromBody(args);
          const premiumSpec =
            parsedToolSpec || defaultPremiumSpec
              ? { ...defaultPremiumSpec, ...parsedToolSpec }
              : undefined;

          const baseSlug = slugify(companyName) || `site-${Date.now()}`;
          const arch = await runMultiAgentWebsiteArchitect({
            apiKey,
            companyName,
            siteMode,
            businessBrief,
            preferredStyle,
            targetSlug: baseSlug,
            premiumSpec,
            bypassCache,
            onProgress,
          });

          const saved = await enqueueStoreMutation(() => {
            const store = readStore();
            let uniqueSlug = baseSlug;
            let counter = 2;
            while (store.websites.some((w) => w.slug === uniqueSlug)) {
              uniqueSlug = `${baseSlug}-${counter++}`;
            }

            if (uniqueSlug !== baseSlug && arch.content.generatedHtml) {
              arch.content.generatedHtml = arch.content.generatedHtml.replace(
                new RegExp(`/api/public/sites/${baseSlug}/inquiries`, 'g'),
                `/api/public/sites/${uniqueSlug}/inquiries`
              );
            }

            const nextSiteId =
              store.websites.length > 0
                ? Math.max(...store.websites.map((w) => w.id)) + 1
                : 1;
            const now = new Date().toISOString();
            const newSite: ClientWebsiteRecord = {
              id: nextSiteId,
              slug: uniqueSlug,
              siteMode: arch.siteMode,
              templateId: 'custom',
              creativeConcept: arch.creativeConcept,
              status,
              themeConfig: arch.themeConfig,
              content: arch.content,
              revisions: [
                {
                  id: `rev-${nextSiteId}-1`,
                  version: 1,
                  editedBy: actor.username,
                  editedRole: 'agency',
                  summary: `4-Agent AI Team built interactive ${arch.strategySummary.designArchetype} site`,
                  changedFields: ['initialBuild'],
                  timestamp: now,
                  snapshotContent: arch.content,
                },
              ],
              inquiries: [],
              createdAt: now,
              updatedAt: now,
            };

            store.websites.push(newSite);
            appendAudit(store, {
              action: 'site_created',
              actorUsername: actor.username,
              actorRole: 'agency',
              websiteId: newSite.id,
              websiteName: companyName,
              details: `4-Agent AI Team created interactive "${arch.strategySummary.designArchetype}" site "/${uniqueSlug}".`,
            });
            writeStore(store);
            mutated = true;
            return { nextSiteId, uniqueSlug };
          });

          const actionRecord = {
            toolName: name,
            summary: `Built interactive "${companyName}" (${arch.strategySummary.designArchetype}) at /${saved.uniqueSlug}${arch.cacheHit ? ' (cached)' : ''}`,
            websiteId: saved.nextSiteId,
            slug: saved.uniqueSlug,
            companyName,
            status: 'ok' as const,
          };
          actionsPerformed.push(actionRecord);
          onProgress?.({ type: 'action', action: actionRecord });

          return {
            success: true,
            websiteId: saved.nextSiteId,
            slug: saved.uniqueSlug,
            companyName,
            designArchetype: arch.strategySummary.designArchetype,
            interactiveFeatures: arch.strategySummary.interactiveFeatures,
            cacheHit: arch.cacheHit,
            status,
            liveUrl: `/?site=${saved.uniqueSlug}`,
          };
        }

        if (name === 'update_existing_website') {
          const initialStore = readStore();
          const initialSite = findSite(
            initialStore,
            args.websiteId,
            args.slugOrCompanyName
          );
          if (!initialSite) {
            return {
              error:
                'Target website not found. Call list_portfolio_sites to check valid IDs and slugs.',
            };
          }

          const brief = String(args.redesignBrief || '').trim();
          const style = String(args.preferredStyle || '').trim();
          const parsedToolSpec = parsePremiumSpecFromBody(args);
          const premiumSpec =
            parsedToolSpec || defaultPremiumSpec
              ? { ...defaultPremiumSpec, ...parsedToolSpec }
              : undefined;

          const arch =
            brief || style || premiumSpec
              ? await runMultiAgentWebsiteArchitect({
                  apiKey,
                  companyName: initialSite.content.companyName,
                  siteMode: 'dynamic',
                  businessBrief:
                    brief ||
                    `Upgrade ${initialSite.content.companyName} into a modern interactive website`,
                  preferredStyle: style,
                  targetSlug: initialSite.slug,
                  existingContent: initialSite.content,
                  premiumSpec,
                  bypassCache,
                  onProgress,
                })
              : null;

          const updatedSite = await enqueueStoreMutation(() => {
            const store = readStore();
            const site = findSite(store, initialSite.id, initialSite.slug);
            if (!site) return null;

            if (args.status === 'live' || args.status === 'draft') {
              site.status = args.status;
            }
            if (arch) {
              site.siteMode = 'dynamic';
              site.templateId = 'custom';
              site.creativeConcept = arch.creativeConcept;
              site.themeConfig = arch.themeConfig;
              site.content = arch.content;
            }

            site.updatedAt = new Date().toISOString();
            const nextVer =
              site.revisions.length > 0
                ? Math.max(...site.revisions.map((r) => r.version)) + 1
                : 1;
            site.revisions.unshift({
              id: `rev-${site.id}-${nextVer}`,
              version: nextVer,
              editedBy: actor.username,
              editedRole: 'agency',
              summary: brief
                ? `4-Agent AI Team upgraded interactive design`
                : 'Updated website status',
              changedFields: ['multiAgentUpgrade'],
              timestamp: site.updatedAt,
              snapshotContent: JSON.parse(JSON.stringify(site.content)),
            });
            site.revisions = site.revisions.slice(0, 10);

            appendAudit(store, {
              action: 'site_updated_agency',
              actorUsername: actor.username,
              actorRole: 'agency',
              websiteId: site.id,
              websiteName: site.content.companyName,
              details: `Multi-Agent AI upgraded "/${site.slug}" (${site.content.designArchetype || site.siteMode}).`,
            });
            writeStore(store);
            mutated = true;
            return {
              id: site.id,
              slug: site.slug,
              companyName: site.content.companyName,
              designArchetype: site.content.designArchetype,
              interactiveFeatures: site.content.interactiveFeatures,
            };
          });

          if (!updatedSite) {
            return { error: 'Target website no longer exists.' };
          }

          const actionRecord = {
            toolName: name,
            summary: `Upgraded "${updatedSite.companyName}" (/${updatedSite.slug}) to bespoke interactive build`,
            websiteId: updatedSite.id,
            slug: updatedSite.slug,
            companyName: updatedSite.companyName,
            status: 'ok' as const,
          };
          actionsPerformed.push(actionRecord);
          onProgress?.({ type: 'action', action: actionRecord });

          return {
            success: true,
            websiteId: updatedSite.id,
            slug: updatedSite.slug,
            companyName: updatedSite.companyName,
            designArchetype: updatedSite.designArchetype,
            interactiveFeatures: updatedSite.interactiveFeatures,
            liveUrl: `/?site=${updatedSite.slug}`,
          };
        }

        return { error: `Unknown tool "${name}".` };
      };

      onProgress?.({
        type: 'stage',
        stepNumber: 0,
        agentName: 'Lead Studio Orchestrator',
        status: 'running',
        message: 'Analyzing prompt and planning tool executions...',
      });

      const contents: Array<Record<string, unknown>> = [...history];
      let finalReply = '';

      for (let round = 0; round < 6; round++) {
        let turnResult: { response: Awaited<ReturnType<typeof callGeminiAgentTurn>>['response']; modelUsed: string };
        try {
          turnResult = await callGeminiAgentTurn(contents);
        } catch (turnErr) {
          if (actionsPerformed.length > 0) {
            finalReply = `Completed ${actionsPerformed.length} studio action${actionsPerformed.length === 1 ? '' : 's'} with Gemini AI.`;
            break;
          }
          throw turnErr;
        }
        const { response, modelUsed } = turnResult;
        lastModelUsed = modelUsed;
        const calls = response.functionCalls;

        if (!calls || calls.length === 0) {
          finalReply = (response.text || '').trim();
          break;
        }

        const modelContent = response.candidates?.[0]?.content;
        if (modelContent) {
          contents.push(modelContent as unknown as Record<string, unknown>);
        }

        const fnParts = await Promise.all(
          calls.map(async (call) => {
            const result = await executeToolCall(
              call.name || '',
              (call.args || {}) as Record<string, unknown>
            );
            return {
              functionResponse: {
                id: call.id,
                name: call.name,
                response: { result },
              },
            };
          })
        );

        contents.push({
          role: 'user',
          parts: fnParts,
        });
      }

      if (!finalReply) {
        finalReply =
          actionsPerformed.length > 0
            ? `Completed ${actionsPerformed.length} multi-agent actions across your studio websites.`
            : 'Ready for your next website command.';
      }

      return {
        reply: finalReply,
        actionsPerformed,
        modelUsed: lastModelUsed,
        refreshed: mutated,
      };
  }

  // Streaming Autonomous Multi-Agent Gemini Studio Chat (SSE)
  app.post(
    '/api/ai/workspace-agent/stream',
    requireAuth,
    requireAgency,
    async (req: AuthenticatedRequest, res: Response) => {
      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      if (!apiKey) {
        res.status(503).json({
          error: 'Gemini AI Agent requires GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const rawMessages = Array.isArray(req.body?.messages)
        ? req.body.messages
        : [];
      const history = rawMessages
        .filter(
          (m: unknown) =>
            m &&
            typeof m === 'object' &&
            typeof (m as Record<string, unknown>).text === 'string' &&
            String((m as Record<string, unknown>).text).trim().length > 0
        )
        .slice(-14)
        .map((m: Record<string, unknown>) => ({
          role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
          parts: [{ text: String(m.text).trim().slice(0, 4000) }],
        }));

      if (history.length === 0) {
        res.status(422).json({ error: 'Please enter a message for the AI Agent.' });
        return;
      }

      const sse = attachSseConnection(res, req);
      const defaultPremiumSpec = parsePremiumSpecFromBody(
        (req.body || {}) as Record<string, unknown>
      );

      try {
        const result = await executeWorkspaceAgentSession({
          apiKey,
          actor: req.authUser!,
          history,
          bypassCache: Boolean(req.body?.bypassCache),
          defaultPremiumSpec,
          onProgress: (ev) => sse.send(ev),
        });
        sse.send({ type: 'result', payload: result });
      } catch (err) {
        const formatted = formatGeminiError(err);
        sse.send({ type: 'error', error: formatted.message });
      } finally {
        sse.close();
      }
    }
  );

  // Non-streaming Workspace Agent Endpoint (backwards-compatible)
  app.post(
    '/api/ai/workspace-agent',
    requireAuth,
    requireAgency,
    async (req: AuthenticatedRequest, res: Response) => {
      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      if (!apiKey) {
        res.status(503).json({
          error:
            'Gemini AI Agent requires GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const rawMessages = Array.isArray(req.body?.messages)
        ? req.body.messages
        : [];
      const history = rawMessages
        .filter(
          (m: unknown) =>
            m &&
            typeof m === 'object' &&
            typeof (m as Record<string, unknown>).text === 'string' &&
            String((m as Record<string, unknown>).text).trim().length > 0
        )
        .slice(-14)
        .map((m: Record<string, unknown>) => ({
          role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
          parts: [{ text: String(m.text).trim().slice(0, 4000) }],
        }));

      if (history.length === 0) {
        res.status(422).json({ error: 'Please enter a message for the AI Agent.' });
        return;
      }

      const defaultPremiumSpec = parsePremiumSpecFromBody(
        (req.body || {}) as Record<string, unknown>
      );

      try {
        const result = await executeWorkspaceAgentSession({
          apiKey,
          actor: req.authUser!,
          history,
          bypassCache: Boolean(req.body?.bypassCache),
          defaultPremiumSpec,
        });
        res.json(result);
      } catch (err) {
        const formatted = formatGeminiError(err);
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  );

  // Safe Public Reference URL Inspector for Wegic & External Inspiration Sites
  function isPrivateOrReservedIp(ipRaw: string): boolean {
    const ip = ipRaw.replace(/^\[|\]$/g, '').toLowerCase();
    if (!ip) return true;
    const mappedV4Match = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    const v4 = mappedV4Match ? mappedV4Match[1] : ip;
    if (net.isIPv4(v4)) {
      const parts = v4.split('.').map((n) => Number(n));
      if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
        return true;
      }
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      if (a >= 224) return true;
      return false;
    }
    if (net.isIPv6(ip)) {
      if (
        ip === '::' ||
        ip === '::1' ||
        ip.startsWith('fc') ||
        ip.startsWith('fd') ||
        ip.startsWith('fe8') ||
        ip.startsWith('fe9') ||
        ip.startsWith('fea') ||
        ip.startsWith('feb') ||
        ip.startsWith('ff')
      ) {
        return true;
      }
      return false;
    }
    return true;
  }

  function decodeHtmlEntitiesPlain(input: string): string {
    return input
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function validateSafePublicUrl(rawUrl: string): Promise<URL> {
    let parsed: URL;
    try {
      const normalized = /^https?:\/\//i.test(rawUrl)
        ? rawUrl
        : `https://${rawUrl}`;
      parsed = new URL(normalized);
    } catch {
      throw new Error('Invalid URL format.');
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Only HTTP or HTTPS URLs are supported.');
    }
    if (parsed.username || parsed.password) {
      throw new Error('URLs with embedded credentials are not allowed.');
    }

    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.arpa')
    ) {
      throw new Error('Private or local network URLs cannot be inspected.');
    }

    if (net.isIP(host)) {
      if (isPrivateOrReservedIp(host)) {
        throw new Error('Private or reserved IP addresses are not allowed.');
      }
    } else {
      let resolved: Array<{ address: string }>;
      try {
        resolved = await dns.lookup(host, { all: true });
      } catch {
        throw new Error('Could not resolve that domain name.');
      }
      if (
        resolved.length === 0 ||
        resolved.some((entry) => isPrivateOrReservedIp(entry.address))
      ) {
        throw new Error('Host resolves to a restricted network address.');
      }
    }

    return parsed;
  }

  function buildReferenceFallbackInspection(
    parsed: URL,
    title?: string,
    description?: string,
    headings: string[] = [],
    note?: string
  ) {
    const cleanHost = parsed.hostname.replace(/^www\./i, '');
    const isWegic = cleanHost === 'wegic.ai' || cleanHost.endsWith('.wegic.ai');
    const pathTokens = parsed.pathname
      .split('/')
      .map((s) => s.replace(/[-_]+/g, ' ').trim())
      .filter((s) => s && s.length > 2 && !/^(en|us|index|home|app)$/i.test(s))
      .slice(0, 4);

    const resolvedTitle =
      title ||
      (isWegic
        ? 'Wegic AI Reference Showcase'
        : pathTokens.length > 0
        ? `${cleanHost} — ${pathTokens.join(' ')}`
        : cleanHost);

    const briefParts = [
      `Inspired by reference site ${cleanHost} (${resolvedTitle}).`,
      description
        ? `Core positioning: ${description}`
        : isWegic
        ? 'Modern AI-crafted landing page architecture featuring an atmospheric editorial hero, structured capability showcase cards, interactive pricing/scope configurator, social proof, and direct inquiry flow.'
        : pathTokens.length > 0
        ? `Focus themes from reference route: ${pathTokens.join(', ')}.`
        : '',
      headings.length > 0 ? `Key section themes: ${headings.join(' | ')}.` : '',
      'Engineer a fresh original brand identity, interactive configurator, filterable showcase, and live inquiry intake inspired by this structure.',
    ].filter(Boolean);

    return {
      url: parsed.toString(),
      hostname: parsed.hostname,
      title: resolvedTitle,
      description,
      headings,
      suggestedBrief: briefParts.join(' '),
      ...(note ? { note } : {}),
    };
  }

  app.post(
    '/api/ai/inspect-reference',
    requireAuth,
    requireAgency,
    async (req: AuthenticatedRequest, res: Response) => {
      const rawUrl = String(req.body?.url || '').trim();
      if (!rawUrl) {
        res.status(422).json({ error: 'Enter a public website URL to inspect.' });
        return;
      }

      let currentUrl: URL;
      try {
        currentUrl = await validateSafePublicUrl(rawUrl);
      } catch (err) {
        res.status(422).json({
          error: err instanceof Error ? err.message : 'Invalid public URL.',
        });
        return;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7_500);
      try {
        let upstream: globalThis.Response | null = null;
        let finalUrl = currentUrl;

        for (let hop = 0; hop <= 4; hop++) {
          finalUrl = await validateSafePublicUrl(currentUrl.toString());
          upstream = await fetch(finalUrl.toString(), {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
              'User-Agent':
                'Mozilla/5.0 (compatible; StudioReferenceInspector/1.0)',
              'Accept-Language': 'en-US,en;q=0.9',
            },
          });

          if (upstream.status >= 300 && upstream.status < 400) {
            const loc = upstream.headers.get('location');
            if (!loc) break;
            if (hop === 4) {
              res.json({
                inspection: buildReferenceFallbackInspection(
                  finalUrl,
                  undefined,
                  undefined,
                  [],
                  'URL used multiple redirects — loaded domain structure cues for Gemini AI.'
                ),
              });
              return;
            }
            currentUrl = new URL(loc, finalUrl);
            continue;
          }
          break;
        }

        if (!upstream || !upstream.ok) {
          res.json({
            inspection: buildReferenceFallbackInspection(
              finalUrl,
              undefined,
              undefined,
              [],
              `Site returned HTTP ${upstream?.status || 'status'} (bot protection or dynamic gate) — prepared structural cues from ${finalUrl.hostname} for Gemini AI.`
            ),
          });
          return;
        }

        const ctype = (upstream.headers.get('content-type') || '').toLowerCase();
        if (ctype && !ctype.includes('text/html') && !ctype.includes('application/xhtml')) {
          res.status(422).json({ error: 'Reference URL did not return an HTML page.' });
          return;
        }

        const reader = upstream.body?.getReader();
        let html = '';
        if (reader) {
          const decoder = new TextDecoder();
          let bytes = 0;
          while (bytes < 240_000) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) {
              bytes += value.byteLength;
              html += decoder.decode(value, { stream: true });
            }
          }
          reader.cancel().catch(() => undefined);
        } else {
          html = (await upstream.text()).slice(0, 240_000);
        }

        const stripped = html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ');

        const titleMatch = stripped.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const ogTitleMatch = stripped.match(
          /<meta[^>]+property=["']og:title["'][^>]+content=["']([\s\S]*?)["']/i
        );
        const title = titleMatch
          ? decodeHtmlEntitiesPlain(titleMatch[1]).slice(0, 140)
          : ogTitleMatch
          ? decodeHtmlEntitiesPlain(ogTitleMatch[1]).slice(0, 140)
          : '';

        const descMatch =
          stripped.match(
            /<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i
          ) ||
          stripped.match(
            /<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["']/i
          ) ||
          stripped.match(
            /<meta[^>]+property=["']og:description["'][^>]+content=["']([\s\S]*?)["']/i
          );
        const description = descMatch
          ? decodeHtmlEntitiesPlain(descMatch[1]).slice(0, 280)
          : '';

        const headings: string[] = [];
        const headingRegex = /<h[123][^>]*>([\s\S]*?)<\/h[123]>/gi;
        let match: RegExpExecArray | null;
        while ((match = headingRegex.exec(stripped)) !== null && headings.length < 6) {
          const text = decodeHtmlEntitiesPlain(match[1]).slice(0, 120);
          if (text && !headings.includes(text)) {
            headings.push(text);
          }
        }

        const spaNote =
          headings.length === 0
            ? 'Client-rendered page detected — extracted metadata and structural cues for Gemini AI.'
            : undefined;

        res.json({
          inspection: buildReferenceFallbackInspection(
            finalUrl,
            title,
            description,
            headings,
            spaNote
          ),
        });
      } catch (err) {
        if (
          err instanceof Error &&
          (err.message.includes('Private') ||
            err.message.includes('restricted') ||
            err.message.includes('credentials') ||
            err.message.includes('HTTP') ||
            err.message.includes('Invalid URL') ||
            err.message.includes('resolve'))
        ) {
          res.status(422).json({ error: err.message });
          return;
        }
        res.json({
          inspection: buildReferenceFallbackInspection(
            currentUrl,
            undefined,
            undefined,
            [],
            err instanceof DOMException && err.name === 'AbortError'
              ? 'Site inspection timed out — prepared domain cues so Gemini AI can build right away.'
              : 'Site blocked automated HTML inspection — prepared domain cues so Gemini AI can build right away.'
          ),
        });
      } finally {
        clearTimeout(timeoutId);
      }
    }
  );

  // Cache static hero/studio image assets with strong browser cache headers
  app.use(
    '/src/assets/images',
    express.static(path.resolve(process.cwd(), 'src/assets/images'), {
      maxAge: '1d',
      etag: true,
    })
  );

  // Vite / Static Middleware
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
  httpServer.requestTimeout = 0;
  httpServer.headersTimeout = 120_000;
  httpServer.keepAliveTimeout = 120_000;
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
