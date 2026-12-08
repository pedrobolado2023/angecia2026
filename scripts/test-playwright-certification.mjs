// Teste E2E automatizado com Playwright para os 6 pilares de certificação Hotelbeds APItude.
// Uso: node scripts/test-playwright-certification.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const PORT = 3099;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function buildMockHotels(count = 15) {
  const categories = [
    { code: "5EST", name: "5 ESTRELAS", acc: "H" },
    { code: "3LL", name: "3 KEYS", acc: "P" },
    { code: "4EST", name: "4 ESTRELAS", acc: "H" },
  ];
  return Array.from({ length: count }, (_, idx) => {
    const cat = categories[idx % categories.length];
    const code = 900001 + idx;
    const gallery = Array.from({ length: 15 }, (_, g) =>
      `https://photos.hotelbeds.com/giata/mock/${code}/img_${g + 1}.jpg`
    );
    const net = 800 + idx * 50;
    return {
      code,
      name: `Hotel Certificação ${idx + 1}`,
      categoryCode: cat.code,
      categoryName: cat.name,
      accommodationTypeCode: cat.acc,
      destinationCode: "RIO",
      destinationName: "Rio de Janeiro",
      zoneName: idx % 2 === 0 ? "Copacabana" : "Ipanema",
      city: "Rio de Janeiro",
      address: `Av. Atlântica, ${100 + idx}`,
      phone: `+55 21 3000-${String(1000 + idx)}`,
      minRate: net,
      maxRate: net + 200,
      currency: "BRL",
      originalCurrency: "EUR",
      fxRateToBRL: 6.0,
      heroImage: gallery[0],
      gallery,
      description: `Descrição completa do Hotel Certificação ${idx + 1} para validação da Content API.`,
      facilities: [
        "Wi-Fi gratuito",
        "Garagem (cobrado à parte)",
        "Piscina externa",
        "Recepção 24h",
      ],
      interestPoints: [
        { name: "Praia de Copacabana", distance: "250" },
        { name: "Cristo Redentor", distance: "4500" },
      ],
      remarks: [
        "Estacionamento cobrado à parte no local.",
        "Apresentar documento oficial no check-in.",
      ],
      hospedeClubPricing: {
        netRate: net,
        barRate: net + 250,
        memberPixPrice: Math.round(net * 1.16),
      },
      rooms: [
        {
          code: "DBL.ST",
          name: "Quarto Duplo Standard",
          heroImage: gallery[0],
          gallery: gallery.slice(0, 3),
          rates: [
            {
              offerToken: `mock-token-${code}`,
              rateKey: `20270210|20270212|W|1|${code}|DBL.ST|BAR|BB`,
              rateClass: "NOR",
              rateType: "BOOKABLE",
              net,
              originalNet: Math.round((net / 6) * 100) / 100,
              originalCurrency: "EUR",
              fxRate: 6.0,
              allotted: 3,
              paymentType: "AT_WEB",
              boardCode: "BB",
              boardName: "ALOJAMENTO E CAFÉ DA MANHÃ",
              packaging: false,
              promotions: ["Desconto Compra Antecipada"],
              rateComments: "Taxa municipal de 13.12 BRL por noite pagável na chegada.",
              supplierCancellationPolicies: [
                { amount: "120.50", from: "2027-02-05T23:59:00-03:00" },
              ],
            },
            {
              offerToken: `mock-token-recheck-${code}`,
              rateKey: `20270210|20270212|W|1|${code}|DBL.ST|BAR|HB`,
              rateClass: "NOR",
              rateType: "RECHECK",
              net: net + 150,
              originalNet: Math.round(((net + 150) / 6) * 100) / 100,
              originalCurrency: "EUR",
              fxRate: 6.0,
              allotted: 2,
              paymentType: "AT_WEB",
              boardCode: "HB",
              boardName: "MEIA PENSÃO",
              packaging: false,
              promotions: [],
              supplierCancellationPolicies: [
                { amount: "150.00", from: "2027-02-05T23:59:00-03:00" },
              ],
            },
          ],
        },
      ],
    };
  });
}

async function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Servidor não respondeu em ${url}`);
}

async function main() {
  const server = spawn(
    process.platform === "win32" ? "cmd.exe" : "npx",
    process.platform === "win32"
      ? ["/c", "npx", "next", "start", "-H", "127.0.0.1", "-p", String(PORT)]
      : ["next", "start", "-H", "127.0.0.1", "-p", String(PORT)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: "production",
        CUSTOMER_SESSION_SECRET: process.env.CUSTOMER_SESSION_SECRET || "playwright-test-secret-0123456789abcdef",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  let browser;
  try {
    await waitForServer(BASE_URL);

    // 1. Verificar proteção do /api/hotelbeds/status sem sessão admin
    const statusRes = await fetch(`${BASE_URL}/api/hotelbeds/status`);
    assert.equal(statusRes.status, 401, "/api/hotelbeds/status deve exigir autenticação admin");
    console.log("PASS 1: /api/hotelbeds/status protegido com HTTP 401 sem autenticação.");

    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    let availabilityCalls = 0;
    const mockHotels = buildMockHotels(15);
    const tinyPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64"
    );

    await page.route("https://photos.hotelbeds.com/giata/**", async (route) => {
      await route.fulfill({ status: 200, contentType: "image/png", body: tinyPng });
    });

    await page.route("**/api/hotelbeds/availability**", async (route) => {
      availabilityCalls++;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          isSimulation: false,
          checkIn: "2027-02-10",
          checkOut: "2027-02-12",
          total: mockHotels.length,
          hotels: mockHotels,
          contentIncomplete: false,
        }),
      });
    });

    await page.route("**/api/auth/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          authenticated: true,
          customer: {
            id: "MEM-INTL",
            fullName: "Carlos Evaluation",
            email: "cert@hotelbeds.test",
            whatsapp: "+34 612 345 678",
            country: "Espanha",
            cpf: "ES12345678",
          },
        }),
      });
    });

    await page.route("**/api/bookings", async (route) => {
      const body = route.request().postDataJSON();
      if (body?.action === "quote") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            orderId: "00000000-0000-4000-8000-000000000099",
            state: "quoted",
            amount: 928.0,
            method: "pix",
            conditions: {
              cancellationPolicy: {
                source: "hotel",
                lines: ["A partir de 2027-02-05T23:59:00-03:00 (horário do destino): multa de 120.50 EUR."],
              },
              rateComments: "Taxa municipal de 13.12 BRL por noite pagável na chegada. Estacionamento cobrado à parte.",
            },
          }),
        });
        return;
      }
      await route.continue();
    });

    // 2. Navegar diretamente para /resultados com 2 adultos + 2 crianças (idades reais 10 e 3)
    await page.goto(
      `${BASE_URL}/resultados?destino=Rio+de+Janeiro&entrada=2027-02-10&saida=2027-02-12&adultos=2&criancas=1&bebes=1&idadesCriancas=10&idadesInfantis=3`,
      { waitUntil: "networkidle" }
    );
    await page.waitForSelector("article", { timeout: 15000 });
    const callsAfterSearch = availabilityCalls;
    assert(callsAfterSearch >= 1, "Deve consultar Availability na busca inicial");

    // 3. Validar paginação (15 hotéis -> 12 na página 1, 3 na página 2) e categorias variadas (estrelas + chaves/apart-hotel)
    const page1Cards = await page.locator("article").count();
    assert.equal(page1Cards, 12, "Página 1 deve exibir exatamente 12 hotéis (Paginação Item 3.1)");
    const paginationNav = page.locator('nav[aria-label="Paginação de resultados"]');
    assert(await paginationNav.isVisible(), "Navegação de paginação deve estar visível");
    const pageText = await page.textContent("main");
    assert(pageText.includes("3 chaves") || pageText.includes("Apart-hotel"), "Categorias diferentes (chaves/apart-hotel) devem ser exibidas (Item 5.2)");

    await paginationNav.getByRole("button", { name: "2" }).click();
    const page2Cards = await page.locator("article").count();
    assert.equal(page2Cards, 3, "Página 2 deve exibir os 3 hotéis restantes");
    assert.equal(availabilityCalls, callsAfterSearch, "Paginação não deve refazer chamada Availability (Item 2.2)");
    console.log("PASS 2: Paginação (12 + 3), categorias (estrelas + chaves/apart-hotel) e zero chamadas extras.");

    // Voltar para página 1 e abrir o primeiro hotel
    await paginationNav.getByRole("button", { name: "1" }).click();
    await page.locator("article").first().getByRole("button", { name: "Ver Tarifas" }).click();
    await page.waitForSelector("#quartos-disponiveis");
    assert.equal(availabilityCalls, callsAfterSearch, "Abrir detalhes do hotel não deve repetir Availability (Item 2.2)");

    // 4. Validar conteúdo do hotel (todas as 15 fotos, telefone, POIs, facilidades pagas, avisos, promoções, RECHECK)
    const detailText = await page.textContent("main");
    assert(detailText.includes("1 / 15"), "Galeria deve mostrar todas as 15 fotos sem truncar em 12 (Item 5.3)");
    assert(detailText.includes("+55 21 3000-1000"), "Telefone do hotel deve aparecer na ficha (Item 4.2/5.6)");
    assert(detailText.includes("Praia de Copacabana (250 m)"), "Pontos de interesse com distância devem aparecer (Item 5.6)");
    assert(detailText.includes("Garagem (cobrado à parte)"), "Facilidades pagas devem aparecer marcadas (Item 5.4)");
    assert(detailText.includes("Informações e avisos da hospedagem"), "Contract remarks/avisos devem aparecer na ficha (Item 5.6)");
    assert(detailText.includes("Promoção: Desconto Compra Antecipada"), "Promoções devem aparecer destacadas (Item 2.7)");
    assert(detailText.includes("Disponibilidade e preço sujeitos à confirmação"), "Aviso de tarifa RECHECK deve aparecer");
    console.log("PASS 3: Ficha do hotel validada (15 fotos, telefone, POIs, facilidades pagas, avisos, promoções, RECHECK).");

    // 5. Selecionar tarifa e validar Checkout (sem impostos falsos inclusos, documento internacional, rateComments ANTES do aceite)
    await page.locator("#quartos-disponiveis").getByRole("button", { name: /Selecionar/i }).first().click();
    await page.waitForSelector("text=1. Titular da Reserva");
    const checkoutText = await page.textContent("main");
    assert(!checkoutText.includes("Inclusos (R$ 0,00)"), "Não deve exibir texto enganoso 'Impostos & ISS: Inclusos (R$ 0,00)'");
    assert(!checkoutText.includes("Taxa de serviço hoteleiro:"), "Não deve exibir texto fixo 'Taxa de serviço hoteleiro: Inclusa'");
    assert(checkoutText.includes("Passaporte / Documento ID"), "Checkout internacional deve aceitar Passaporte/ID");
    assert(await page.locator("#terms-checkbox-section").count() === 0, "Checkbox de aceite só deve aparecer após exibir as condições da tarifa (Item 3.9)");

    // Preencher segundo adulto + crianças para acionar cotação (sem precisar marcar termos antes!)
    await page.getByPlaceholder("Ex: Maria").fill("Ana");
    await page.getByPlaceholder("Ex: Pereira").last().fill("Evaluation");
    await page.getByLabel("Nome de Criança 1", { exact: true }).fill("Lucas");
    await page.getByLabel("Sobrenome de Criança 1", { exact: true }).fill("Evaluation");
    await page.getByLabel("Nome de Infantil 1", { exact: true }).fill("Sofia");
    await page.getByLabel("Sobrenome de Infantil 1", { exact: true }).fill("Evaluation");
    await page.getByRole("button", { name: "Conferir preço e condições da tarifa" }).click();

    await page.waitForSelector("#hotelbeds-rate-conditions");
    const conditionsText = await page.locator("#hotelbeds-rate-conditions").textContent();
    assert(conditionsText.includes("Taxa municipal de 13.12 BRL"), "Rate comments devem ser exibidos antes do pagamento (Item 3.9)");
    assert(conditionsText.includes("2027-02-05T23:59:00-03:00"), "Política de cancelamento com fuso do destino deve ser exibida (Item 3.8)");
    assert(await page.locator("#terms-checkbox-section").isVisible(), "Checkbox de aceite deve aparecer após exibir as condições");
    assert.equal(availabilityCalls, callsAfterSearch, "Checkout quote BOOKABLE não deve repetir Availability (Item 2.2)");
    console.log("PASS 4: Checkout internacional, taxa transparente e ordem correta de rateComments validados.");

    // 6. Validar modal de Cadastro Internacional (qualquer país) em contexto limpo (sem sessão/localStorage)
    const guestContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const guestPage = await guestContext.newPage();
    await guestPage.route("**/api/auth/me", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ authenticated: false }) });
    });
    await guestPage.goto(BASE_URL, { waitUntil: "networkidle" });
    await guestPage.getByRole("button", { name: /Seja Membro/i }).first().click();
    await guestPage.waitForSelector("text=País de Residência / Country", { timeout: 10000 });
    await guestPage.locator("form select").first().selectOption("Espanha");
    const modalText = await guestPage.locator("form").first().textContent();
    assert(modalText.includes("Passaporte / Documento ID"), "Cadastro deve permitir Passaporte/ID para outros países");
    assert(modalText.includes("Código Postal / ZIP Code"), "Cadastro deve permitir Código Postal internacional");
    await guestContext.close();
    console.log("PASS 5: Cadastro internacional (qualquer país) validado no navegador.");

    // 7. Verificação visual/funcional básica no site ao vivo hospedeclub.com.br
    const livePage = await context.newPage();
    const liveResp = await livePage.goto("https://hospedeclub.com.br", { waitUntil: "domcontentloaded", timeout: 30000 });
    assert(liveResp && liveResp.status() === 200, "Site ao vivo hospedeclub.com.br deve responder HTTP 200");
    console.log("PASS 6: Site ao vivo https://hospedeclub.com.br carregou HTTP 200 no Chromium.");

    console.log("\nTODOS OS TESTES PLAYWRIGHT PASSARAM COM SUCESSO!");
  } finally {
    if (browser) await browser.close();
    if (process.platform === "win32" && server.pid) {
      spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      server.kill("SIGTERM");
    }
  }
}

main().catch((err) => {
  console.error("FALHA NO TESTE PLAYWRIGHT:", err);
  process.exitCode = 1;
});
