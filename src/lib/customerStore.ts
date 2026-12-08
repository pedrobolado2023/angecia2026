import { freeMembership } from "./membership";
import fs from "fs";
import path from "path";
import crypto from "crypto";

if (typeof window !== "undefined") {
  throw new Error(
    "[SEGURANÇA HÓSPEDE CLUB] customerStore.ts é exclusivo do Backend (Node.js)."
  );
}

export interface CustomerAddress {
  cep: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface CustomerVerification {
  code: string;
  expiresAt: string;
  verified: boolean;
  attempts: number;
}

export interface CustomerMembership {
  status: "MEMBER" | "TRIAL_ACTIVE" | "EXPIRED" | "ACTIVE_BY_BOOKING" | "SUBSCRIBED";
  trialStartedAt: string;
  trialExpiresAt: string;
  daysRemaining: number;
  subscriptionPlan?: {
    active: boolean;
    priceBRL: number;
    billingCycle: "monthly";
    nextBillingAt?: string;
    paymentMethod?: "PIX" | "CARD";
  };
}

export interface CustomerSearchEvent {
  query: string;
  destinationName: string;
  checkInDate: string;
  nights: number;
  guests: number;
  timestamp: string;
}

export interface CustomerViewedHotelEvent {
  hotelId: string;
  hotelName: string;
  cityName: string;
  stateCode: string;
  timestamp: string;
}

export interface CustomerCheckoutIntentEvent {
  hotelId: string;
  hotelName: string;
  roomName: string;
  paymentMethod: "PIX" | "CARD";
  estimatedTotal: number;
  nights: number;
  checkInDate: string;
  converted: boolean;
  timestamp: string;
}

export interface CustomerBookingRecord {
  bookingId: string;
  voucherCode: string;
  hotelId: string;
  hotelName: string;
  roomName: string;
  checkInDate: string;
  nights: number;
  guests: number;
  paymentMethod: "PIX" | "CARD";
  totalPaid: number;
  cashbackEarned: number;
  createdAt: string;
}

export interface CustomerCRMRecord {
  id: string;
  fullName: string;
  email: string;
  whatsapp: string;
  country?: string;
  cpf?: string;
  address?: CustomerAddress;
  passwordHash?: string;
  sessionVersion?: number;
  verification?: CustomerVerification;
  membership?: CustomerMembership;
  cityOrigin: string;
  preferredDestinations: string[];
  travelProfile: "Casal" | "Família" | "Villas & Grupos";
  authMethod: "Cadastro Clube" | "WhatsApp VIP" | "Google" | "Apple" | "Checkout Direto";
  marketingOptIn: boolean;
  lgpdConsentTimestamp: string;
  createdAt: string;
  lastActiveAt: string;
  favoriteHotelIds: string[];
  favoriteHotelNames: string[];
  searchHistory: CustomerSearchEvent[];
  viewedHotels: CustomerViewedHotelEvent[];
  checkoutIntents: CustomerCheckoutIntentEvent[];
  bookings: CustomerBookingRecord[];
  campaignTags: string[];
}

export interface CampaignBroadcastRecord {
  id: string;
  title: string;
  channel: "WhatsApp VIP" | "E-mail Editorial" | "Push + WhatsApp";
  segmentFilter: string;
  discountOffer: string;
  destinationFocus: string;
  messageTemplate: string;
  recipientsCount: number;
  createdAt: string;
}

interface CRMDatabaseSchema {
  customers: CustomerCRMRecord[];
  campaigns: CampaignBroadcastRecord[];
  updatedAt: string;
}

const DATA_DIR = process.env.NODE_ENV !== "production" && process.env.CRM_DATA_DIR
  ? path.resolve(/* turbopackIgnore: true */ process.env.CRM_DATA_DIR)
  : path.join(process.cwd(), "data");
const DB_FILE_PATH = path.join(DATA_DIR, "customers_crm.json");

/**
 * Utilitários criptográficos de senha e código de segurança
 */
function legacyHash(password: string): string {
  return crypto
    .createHash("sha256")
    .update(`${password}:hospede_club_salt_2026`)
    .digest("hex");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

// Fingerprints de senhas padrão antigas, aceitas apenas no código legado.
const retiredSeedHashes = new Set(["11af28d43e170f80280ab3c087dbeddd88a17a94518735d97d26113a7f3d6397", "7d7191aa82a17b5d3abfe77e42c0237cbb35c615d8e784dbbd98c87bd5cf9386"]);

export function verifyPassword(password: string, stored?: string): boolean {
  if (!stored || password.length > 256) return false;
  if (retiredSeedHashes.has(stored)) return false;
  const parsed = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(stored);
  if (!parsed && !/^[a-f0-9]{64}$/.test(stored)) return false;
  const expected = Buffer.from(parsed ? parsed[2] : stored, "hex");
  const actual = parsed ? crypto.scryptSync(password, parsed[1], 64) : Buffer.from(legacyHash(password), "hex");
  return crypto.timingSafeEqual(actual, expected);
}

export function generateVerificationCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function sanitizeCpf(raw: string): string {
  return (raw || "").replace(/\D/g, "");
}

export function sanitizePhone(raw: string): string {
  return (raw || "").replace(/\D/g, "");
}

/**
 * A conta de membro é gratuita para todos os clientes cadastrados.
 */
export function computeMembershipStatus(customer: CustomerCRMRecord): CustomerMembership {
  return freeMembership(customer.createdAt);
}

const INITIAL_SEED_CUSTOMERS: CustomerCRMRecord[] = [
  {
    id: "MEM-359468",
    fullName: "Pedro Henrique Bonfim",
    email: "pedrohenriquebonfim156@gmail.com",
    whatsapp: "+55 (62) 99347-3656",
    cpf: "123.456.789-00",
    address: {
      cep: "74000-000",
      street: "Avenida Central",
      number: "100",
      complement: "Sala VIP",
      neighborhood: "Setor Bueno",
      city: "Goiânia",
      state: "GO",
    },
    verification: {
      code: "359468",
      expiresAt: "2027-01-01T00:00:00.000Z",
      verified: true,
      attempts: 0,
    },
    membership: {
      status: "TRIAL_ACTIVE",
      trialStartedAt: new Date().toISOString(),
      trialExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      daysRemaining: 7,
    },
    cityOrigin: "Goiânia (GO)",
    preferredDestinations: ["Rio de Janeiro, Búzios & Angra", "Maceió & Maragogi", "Gramado & Vale dos Vinhedos"],
    travelProfile: "Casal",
    authMethod: "Cadastro Clube",
    marketingOptIn: true,
    lgpdConsentTimestamp: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
    favoriteHotelIds: [],
    favoriteHotelNames: [],
    searchHistory: [],
    viewedHotels: [],
    checkoutIntents: [],
    bookings: [],
    campaignTags: ["Membro Private Ativo", "Administrador VIP", "PostgreSQL Conectado"],
  },
  {
    id: "MEM-8492",
    fullName: "Pedro Pereira",
    email: "membro@hospedeclub.com.br",
    whatsapp: "+55 (11) 99812-4400",
    cpf: "123.456.789-00",
    address: {
      cep: "01310-100",
      street: "Avenida Paulista",
      number: "1000",
      complement: "Apto 142",
      neighborhood: "Bela Vista",
      city: "São Paulo",
      state: "SP",
    },
    verification: {
      code: "849201",
      expiresAt: "2027-01-01T00:00:00.000Z",
      verified: true,
      attempts: 0,
    },
    membership: {
      status: "TRIAL_ACTIVE",
      trialStartedAt: new Date().toISOString(),
      trialExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      daysRemaining: 7,
    },
    cityOrigin: "São Paulo (SP)",
    preferredDestinations: ["Rio de Janeiro, Búzios & Angra", "Maceió & Maragogi", "Gramado & Vale dos Vinhedos"],
    travelProfile: "Casal",
    authMethod: "Cadastro Clube",
    marketingOptIn: true,
    lgpdConsentTimestamp: "2026-11-08T14:20:00.000Z",
    createdAt: "2026-11-08T14:20:00.000Z",
    lastActiveAt: new Date().toISOString(),
    favoriteHotelIds: ["velluto-palace-sao-conrado", "reserva-corais-maragogi"],
    favoriteHotelNames: [
      "Palácio Atlântico São Conrado & Spa",
      "Reserva dos Corais Private Bungalows",
    ],
    searchHistory: [],
    viewedHotels: [],
    checkoutIntents: [],
    bookings: [],
    campaignTags: ["Membro Private Ativo", "Opt-in WhatsApp"],
  },
];

const INITIAL_SEED_CAMPAIGNS: CampaignBroadcastRecord[] = [
  {
    id: "CAMP-101",
    title: "Flash Deal Membros: Nordeste Pé na Areia (-28% OFF)",
    channel: "WhatsApp VIP",
    segmentFilter: "Opt-in WhatsApp Ativo",
    discountOffer: "Até 28% OFF sobre Tarifa Oficial",
    destinationFocus: "Maceió, Maragogi, Porto de Galinhas & Trancoso",
    messageTemplate:
      "Olá {nome}! Liberamos 2 bangalôs pé na areia com Tarifa Secreta de Membro (até 28% abaixo da tarifa pública) para este mês.",
    recipientsCount: 3,
    createdAt: "2026-11-09T10:00:00.000Z",
  },
];

function computeCampaignTags(customer: CustomerCRMRecord): string[] {
  const tags = new Set<string>(["Membro Private Ativo"]);
  if (customer.marketingOptIn) tags.add("Opt-in WhatsApp");
  if (customer.bookings.length > 0) tags.add("Cliente Com Reserva");
  const hasUnconvertedCheckout = customer.checkoutIntents.some((c) => !c.converted);
  if (hasUnconvertedCheckout && customer.bookings.length === 0) {
    tags.add("Carrinho Abandonado");
  }
  if (customer.favoriteHotelIds.length > 0) {
    tags.add(`Favoritos (${customer.favoriteHotelIds.length})`);
  }
  return Array.from(tags);
}

export function readCRMDatabase(): CRMDatabaseSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE_PATH)) {
      const seedData: CRMDatabaseSchema = {
        customers: INITIAL_SEED_CUSTOMERS.map((customer) => ({ ...customer, membership: computeMembershipStatus(customer) })),
        campaigns: INITIAL_SEED_CAMPAIGNS,
        updatedAt: new Date().toISOString(),
      };
      fs.writeFileSync(DB_FILE_PATH, JSON.stringify(seedData, null, 2), "utf-8");
      return seedData;
    }
    const raw = fs.readFileSync(DB_FILE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as CRMDatabaseSchema;
    if (!Array.isArray(parsed.customers)) {
      parsed.customers = INITIAL_SEED_CUSTOMERS;
    }
    if (!Array.isArray(parsed.campaigns)) {
      parsed.campaigns = INITIAL_SEED_CAMPAIGNS;
    }

    // Garante que cada cliente tenha o membership calculado em tempo real
    parsed.customers = parsed.customers.map((c) => ({
      ...c,
      membership: computeMembershipStatus(c),
    }));

    return parsed;
  } catch {
    return {
      customers: INITIAL_SEED_CUSTOMERS.map((customer) => ({ ...customer, membership: computeMembershipStatus(customer) })),
      campaigns: INITIAL_SEED_CAMPAIGNS,
      updatedAt: new Date().toISOString(),
    };
  }
}

export function writeCRMDatabase(db: CRMDatabaseSchema): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    db.updatedAt = new Date().toISOString();
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify(db, null, 2), "utf-8");
  } catch {
    // fallback silencioso
  }
}

/**
 * Sincroniza um cliente recuperado do PostgreSQL no cache local JSON
 */
export function syncCustomerToLocalStore(customer: CustomerCRMRecord): void {
  try {
    const db = readCRMDatabase();
    const cleanEmail = customer.email.toLowerCase().trim();
    const idx = db.customers.findIndex((c) => c.email.toLowerCase().trim() === cleanEmail);
    if (idx >= 0) {
      db.customers[idx] = { ...db.customers[idx], ...customer };
    } else {
      db.customers.unshift(customer);
    }
    writeCRMDatabase(db);
  } catch {
    // ignore
  }
}

/**
 * =====================================================================
 * SISTEMA OFICIAL DE CADASTRO E VERIFICAÇÃO WHATSAPP
 * =====================================================================
 */

export interface RegisterCustomerInput {
  fullName: string;
  whatsapp: string;
  country?: string;
  cpf: string;
  email: string;
  password?: string;
  autoVerify?: boolean;
  address: CustomerAddress;
}

function normalizeDocumentId(value: string): string {
  return (value || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 20);
}

export function registerCustomerProfile(input: RegisterCustomerInput): {
  customer: CustomerCRMRecord;
  verificationCode: string;
} {
  const db = readCRMDatabase();
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanDoc = normalizeDocumentId(input.cpf);
  const country = (input.country || "Brasil").trim() || "Brasil";
  const now = new Date().toISOString();
  const verifiedNow = Boolean(input.autoVerify && input.password && input.password.length >= 6);

  // Verifica duplicação de e-mail ou documento
  const existing = db.customers.find((c) => {
    const sameEmail = c.email.toLowerCase() === normalizedEmail;
    const sameDoc = Boolean(cleanDoc && c.cpf && normalizeDocumentId(c.cpf) === cleanDoc);
    return sameEmail || sameDoc;
  });

  const verificationCode = generateVerificationCode();
  const codeExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  if (existing) {
    // Se o cliente já existia mas não tinha verificado, atualizamos e geramos novo código
    if (!existing.verification?.verified) {
      existing.fullName = input.fullName.trim();
      existing.whatsapp = input.whatsapp.trim();
      existing.country = country;
      existing.cpf = input.cpf.trim();
      existing.address = input.address;
      if (input.password) existing.passwordHash = hashPassword(input.password);
      existing.verification = {
        code: verificationCode,
        expiresAt: codeExpiresAt,
        verified: verifiedNow,
        attempts: 0,
      };
      existing.membership = freeMembership(now);
      existing.lastActiveAt = now;
      writeCRMDatabase(db);
      return { customer: existing, verificationCode };
    }

    // Se já estava verificado, lança erro para ir para o login
    throw new Error(
      "Este e-mail ou documento já possui cadastro no Hóspede Club. Por favor, acesse a aba 'Entrar'."
    );
  }

  // Cria novo cadastro de cliente
  const newCustomer: CustomerCRMRecord = {
    id: `MEM-${Math.floor(1000 + Math.random() * 9000)}`,
    fullName: input.fullName.trim(),
    email: normalizedEmail,
    whatsapp: input.whatsapp.trim(),
    country,
    cpf: input.cpf.trim(),
    address: input.address,
    passwordHash: input.password ? hashPassword(input.password) : undefined,
    verification: {
      code: verificationCode,
      expiresAt: codeExpiresAt,
      verified: verifiedNow,
      attempts: 0,
    },
    membership: freeMembership(now),
    cityOrigin: `${input.address.city} (${input.address.state})`,
    preferredDestinations: ["Rio de Janeiro, Búzios & Angra", "Maceió & Maragogi"],
    travelProfile: "Casal",
    authMethod: "Cadastro Clube",
    marketingOptIn: true,
    lgpdConsentTimestamp: now,
    createdAt: now,
    lastActiveAt: now,
    favoriteHotelIds: [],
    favoriteHotelNames: [],
    searchHistory: [],
    viewedHotels: [],
    checkoutIntents: [],
    bookings: [],
    campaignTags: ["Membro Private Ativo", "Opt-in WhatsApp", "Aguardando Código WhatsApp"],
  };

  db.customers.unshift(newCustomer);
  writeCRMDatabase(db);

  return { customer: newCustomer, verificationCode };
}

/**
 * Validação do código de 6 dígitos enviado por WhatsApp
 */
export function verifyWhatsAppVerificationCode(
  identifier: string,
  code: string
): CustomerCRMRecord {
  const db = readCRMDatabase();
  const cleanId = identifier.trim().toLowerCase();
  const cleanDigits = identifier.replace(/\D/g, "");

  const customer = db.customers.find((c) => {
    return (
      c.id === identifier ||
      c.email.toLowerCase() === cleanId ||
      (cleanDigits !== "" && sanitizeCpf(c.cpf || "") === cleanDigits) ||
      (cleanDigits !== "" && sanitizePhone(c.whatsapp) === cleanDigits)
    );
  });

  if (!customer) {
    throw new Error("Cadastro não localizado. Verifique os dados ou faça um novo cadastro.");
  }

  if (!customer.verification) {
    throw new Error("Nenhum código de verificação pendente para este cadastro.");
  }

  if (customer.verification.attempts >= 5) {
    throw new Error(
      "Limite de tentativas excedido (5x). Por favor, solicite o reenvio de um novo código."
    );
  }

  const now = Date.now();
  const expiresAt = new Date(customer.verification.expiresAt).getTime();

  if (!Number.isFinite(expiresAt) || now > expiresAt) {
    throw new Error("O código de verificação expirou (15 minutos). Solicite um novo código.");
  }

  if (!/^\d{6}$/.test(code.trim()) || customer.verification.code !== code.trim()) {
    customer.verification.attempts += 1;
    writeCRMDatabase(db);
    throw new Error("Código incorreto. Digite o código de 6 dígitos enviado ao seu WhatsApp.");
  }

  customer.verification.verified = true;
  customer.verification.code = "";
  customer.verification.expiresAt = "";
  customer.verification.attempts = 0;
  customer.lastActiveAt = new Date().toISOString();
  customer.campaignTags = customer.campaignTags.filter((t) => t !== "Aguardando Código WhatsApp");

  writeCRMDatabase(db);
  return customer;
}

/**
 * Reenvio de novo código de verificação
 */
export function resendCustomerWhatsAppCode(identifier: string): {
  customer: CustomerCRMRecord;
  newCode: string;
} {
  const db = readCRMDatabase();
  const cleanId = identifier.trim().toLowerCase();
  const cleanDigits = identifier.replace(/\D/g, "");

  const customer = db.customers.find((c) => {
    return (
      c.id === identifier ||
      c.email.toLowerCase() === cleanId ||
      (cleanDigits !== "" && sanitizeCpf(c.cpf || "") === cleanDigits) ||
      (cleanDigits !== "" && sanitizePhone(c.whatsapp) === cleanDigits)
    );
  });

  if (!customer) {
    throw new Error("Cliente não encontrado.");
  }

  if (Date.parse(customer.verification?.expiresAt || "") > Date.now() + 14 * 60 * 1000) {
    throw new Error("Aguarde um minuto para solicitar outro código.");
  }
  const newCode = generateVerificationCode();
  const codeExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  customer.verification = {
    code: newCode,
    expiresAt: codeExpiresAt,
    verified: customer.verification?.verified || false,
    attempts: 0,
  };
  customer.lastActiveAt = new Date().toISOString();

  writeCRMDatabase(db);
  return { customer, newCode };
}

/**
 * Autenticação de Login (por Senha ou Código WhatsApp)
 */
export function authenticateCustomerCredentials(
  identifier: string,
  secret: string,
  mode: "password" | "code" = "password"
): CustomerCRMRecord {
  const db = readCRMDatabase();
  const cleanId = identifier.trim().toLowerCase();
  const cleanDigits = identifier.replace(/\D/g, "");

  const customer = db.customers.find((c) => {
    return (
      c.email.toLowerCase() === cleanId ||
      (c.cpf && sanitizeCpf(c.cpf) === cleanDigits) ||
      (cleanDigits !== "" && sanitizePhone(c.whatsapp) === cleanDigits)
    );
  });

  if (!customer) {
    throw new Error("Nenhum cadastro encontrado com este e-mail ou CPF.");
  }

  if (mode === "code") return verifyWhatsAppVerificationCode(identifier, secret);
  if (!customer.verification?.verified || !verifyPassword(secret, customer.passwordHash)) {
    throw new Error("Credenciais inválidas ou WhatsApp não confirmado.");
  }
  if (!customer.passwordHash?.startsWith("scrypt:")) customer.passwordHash = hashPassword(secret);

  customer.lastActiveAt = new Date().toISOString();
  customer.membership = computeMembershipStatus(customer);
  writeCRMDatabase(db);

  return customer;
}

/**
 * Consulta de Sessão do Cliente
 */
export function getCustomerSessionProfile(customerId: string): CustomerCRMRecord | null {
  const db = readCRMDatabase();
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) return null;

  customer.membership = computeMembershipStatus(customer);
  return customer;
}

export function upsertCustomerProfile(input: {
  id?: string;
  fullName: string;
  email: string;
  whatsapp: string;
  cpf?: string;
  address?: CustomerAddress;
  cityOrigin?: string;
  preferredDestinations?: string[];
  travelProfile?: "Casal" | "Família" | "Villas & Grupos";
  authMethod?: CustomerCRMRecord["authMethod"];
  marketingOptIn?: boolean;
  favoriteHotelIds?: string[];
  favoriteHotelNames?: string[];
}): CustomerCRMRecord {
  const db = readCRMDatabase();
  const normalizedEmail = input.email.trim().toLowerCase();
  const now = new Date().toISOString();

  let existing = db.customers.find(
    (c) =>
      (input.id && c.id === input.id) ||
      (normalizedEmail && c.email.toLowerCase() === normalizedEmail)
  );

  if (existing) {
    existing.fullName = input.fullName.trim() || existing.fullName;
    existing.email = normalizedEmail || existing.email;
    existing.whatsapp = input.whatsapp.trim() || existing.whatsapp;
    if (input.cpf) existing.cpf = input.cpf;
    if (input.address) existing.address = input.address;
    if (input.cityOrigin) existing.cityOrigin = input.cityOrigin;
    if (input.preferredDestinations && input.preferredDestinations.length > 0) {
      existing.preferredDestinations = input.preferredDestinations;
    }
    if (input.travelProfile) existing.travelProfile = input.travelProfile;
    if (input.authMethod) existing.authMethod = input.authMethod;
    if (typeof input.marketingOptIn === "boolean") {
      existing.marketingOptIn = input.marketingOptIn;
    }
    if (input.favoriteHotelIds) {
      existing.favoriteHotelIds = input.favoriteHotelIds;
    }
    if (input.favoriteHotelNames) {
      existing.favoriteHotelNames = input.favoriteHotelNames;
    }
    existing.lastActiveAt = now;
    existing.campaignTags = computeCampaignTags(existing);
    existing.membership = computeMembershipStatus(existing);
  } else {
    const newCustomer: CustomerCRMRecord = {
      id: input.id || `MEM-${Math.floor(1000 + Math.random() * 9000)}`,
      fullName: input.fullName.trim() || "Membro Hóspede Club",
      email: normalizedEmail || `membro.${Date.now()}@hospedeclub.com.br`,
      whatsapp: input.whatsapp.trim() || "+55 (11) 99999-0000",
      cpf: input.cpf,
      address: input.address,
      cityOrigin: input.cityOrigin || "São Paulo (SP)",
      preferredDestinations:
        input.preferredDestinations && input.preferredDestinations.length > 0
          ? input.preferredDestinations
          : ["Rio de Janeiro, Búzios & Angra", "Maceió & Maragogi"],
      travelProfile: input.travelProfile || "Casal",
      authMethod: input.authMethod || "Cadastro Clube",
      marketingOptIn: input.marketingOptIn ?? true,
      lgpdConsentTimestamp: now,
      createdAt: now,
      lastActiveAt: now,
      verification: {
        code: generateVerificationCode(),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        verified: true,
        attempts: 0,
      },
      membership: freeMembership(now),
      favoriteHotelIds: input.favoriteHotelIds || [],
      favoriteHotelNames: input.favoriteHotelNames || [],
      searchHistory: [],
      viewedHotels: [],
      checkoutIntents: [],
      bookings: [],
      campaignTags: [],
    };
    newCustomer.campaignTags = computeCampaignTags(newCustomer);
    db.customers.unshift(newCustomer);
    existing = newCustomer;
  }

  writeCRMDatabase(db);
  return existing;
}

export function recordCustomerActivity(input: {
  customerId?: string;
  email?: string;
  fullName?: string;
  whatsapp?: string;
  cityOrigin?: string;
  activityType:
    | "SEARCH"
    | "VIEW_HOTEL"
    | "FAVORITE_SYNC"
    | "CHECKOUT_INTENT"
    | "BOOKING_CONFIRMED"
    | "DELETE_ACCOUNT";
  payload: Record<string, unknown>;
}): CustomerCRMRecord | null {
  const db = readCRMDatabase();
  const now = new Date().toISOString();

  if (input.activityType === "DELETE_ACCOUNT") {
    const idx = db.customers.findIndex(
      (c) =>
        (input.customerId && c.id === input.customerId) ||
        (input.email && c.email.toLowerCase() === input.email.toLowerCase())
    );
    if (idx !== -1) {
      db.customers.splice(idx, 1);
      writeCRMDatabase(db);
    }
    return null;
  }

  let customer = db.customers.find(
    (c) =>
      (input.customerId && c.id === input.customerId) ||
      (input.email && c.email.toLowerCase() === input.email.toLowerCase())
  );

  if (!customer) {
    customer = upsertCustomerProfile({
      id: input.customerId,
      fullName: input.fullName || "Visitante Membro",
      email: input.email || "membro@hospedeclub.com.br",
      whatsapp: input.whatsapp || "+55 (11) 99812-4400",
      cityOrigin: input.cityOrigin || "São Paulo (SP)",
    });
    const freshDb = readCRMDatabase();
    customer =
      freshDb.customers.find((c) => c.id === customer!.id) || freshDb.customers[0];
    return recordCustomerActivityWithLoadedDb(freshDb, customer, input.activityType, input.payload, now);
  }

  return recordCustomerActivityWithLoadedDb(db, customer, input.activityType, input.payload, now);
}

function recordCustomerActivityWithLoadedDb(
  db: CRMDatabaseSchema,
  customer: CustomerCRMRecord,
  activityType: string,
  payload: Record<string, unknown>,
  now: string
): CustomerCRMRecord {
  customer.lastActiveAt = now;

  if (activityType === "SEARCH") {
    const searchEvent: CustomerSearchEvent = {
      query: String(payload.query || ""),
      destinationName: String(payload.destinationName || ""),
      checkInDate: String(payload.checkInDate || "2026-11-13"),
      nights: Number(payload.nights || 3),
      guests: Number(payload.guests || 2),
      timestamp: now,
    };
    customer.searchHistory = [searchEvent, ...customer.searchHistory.slice(0, 19)];
    if (
      searchEvent.destinationName &&
      !customer.preferredDestinations.includes(searchEvent.destinationName)
    ) {
      customer.preferredDestinations = [
        searchEvent.destinationName,
        ...customer.preferredDestinations.slice(0, 5),
      ];
    }
  } else if (activityType === "VIEW_HOTEL") {
    const viewEvent: CustomerViewedHotelEvent = {
      hotelId: String(payload.hotelId || ""),
      hotelName: String(payload.hotelName || ""),
      cityName: String(payload.cityName || ""),
      stateCode: String(payload.stateCode || ""),
      timestamp: now,
    };
    customer.viewedHotels = [
      viewEvent,
      ...customer.viewedHotels.filter((v) => v.hotelId !== viewEvent.hotelId).slice(0, 14),
    ];
  } else if (activityType === "FAVORITE_SYNC") {
    if (Array.isArray(payload.favoriteHotelIds)) {
      customer.favoriteHotelIds = payload.favoriteHotelIds.map(String);
    }
    if (Array.isArray(payload.favoriteHotelNames)) {
      customer.favoriteHotelNames = payload.favoriteHotelNames.map(String);
    }
  } else if (activityType === "CHECKOUT_INTENT") {
    const intentEvent: CustomerCheckoutIntentEvent = {
      hotelId: String(payload.hotelId || ""),
      hotelName: String(payload.hotelName || ""),
      roomName: String(payload.roomName || ""),
      paymentMethod: payload.paymentMethod === "CARD" ? "CARD" : "PIX",
      estimatedTotal: Number(payload.estimatedTotal || 0),
      nights: Number(payload.nights || 3),
      checkInDate: String(payload.checkInDate || "2026-11-13"),
      converted: false,
      timestamp: now,
    };
    customer.checkoutIntents = [intentEvent, ...customer.checkoutIntents.slice(0, 9)];
  } else if (activityType === "BOOKING_CONFIRMED") {
    const bookingEvent: CustomerBookingRecord = {
      bookingId: String(payload.bookingId || `BK-${Date.now()}`),
      voucherCode: String(payload.voucherCode || `VL-${Date.now()}`),
      hotelId: String(payload.hotelId || ""),
      hotelName: String(payload.hotelName || ""),
      roomName: String(payload.roomName || ""),
      checkInDate: String(payload.checkInDate || "2026-11-13"),
      nights: Number(payload.nights || 3),
      guests: Number(payload.guests || 2),
      paymentMethod: payload.paymentMethod === "CARD" ? "CARD" : "PIX",
      totalPaid: Number(payload.totalPaid || 0),
      cashbackEarned: Number(payload.cashbackEarned || 0),
      createdAt: now,
    };
    customer.bookings = [bookingEvent, ...customer.bookings];
    customer.checkoutIntents = customer.checkoutIntents.map((intent) =>
      intent.hotelId === bookingEvent.hotelId ? { ...intent, converted: true } : intent
    );
    // Ativa status de membro por nova reserva
    customer.membership = computeMembershipStatus(customer);
  }

  customer.campaignTags = computeCampaignTags(customer);
  writeCRMDatabase(db);
  return customer;
}

export function createCampaignBroadcast(input: {
  title: string;
  channel: CampaignBroadcastRecord["channel"];
  segmentFilter: string;
  discountOffer: string;
  destinationFocus: string;
  messageTemplate: string;
  recipientsCount: number;
}): CampaignBroadcastRecord {
  const db = readCRMDatabase();
  const campaign: CampaignBroadcastRecord = {
    id: `CAMP-${Math.floor(100 + Math.random() * 900)}`,
    title: input.title,
    channel: input.channel,
    segmentFilter: input.segmentFilter,
    discountOffer: input.discountOffer,
    destinationFocus: input.destinationFocus,
    messageTemplate: input.messageTemplate,
    recipientsCount: input.recipientsCount,
    createdAt: new Date().toISOString(),
  };
  db.campaigns.unshift(campaign);
  writeCRMDatabase(db);
  return campaign;
}
