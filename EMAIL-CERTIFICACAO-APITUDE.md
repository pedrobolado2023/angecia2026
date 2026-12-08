# E-mail de Solicitação de Certificação — Hotelbeds / HBX Group (APItude)

> Envie este e-mail para **`apitude@hotelbeds.com`** com cópia para o seu **Account Manager da HBX Group / Hotelbeds** (e, se aplicável, `integrations.btb@hbxgroup.com`).
> Antes de enviar, preencha os campos entre `[colchetes]` com uma conta de teste já cadastrada e ativa no site, um cartão de teste do Mercado Pago e anexe um **voucher PDF gerado após o deploy desta versão** (sem preço exibido e com a cláusula `Payable through ... VAT: ... Reference: ...`).

---

**To:** `apitude@hotelbeds.com`
**Cc:** `[e-mail do seu Account Manager HBX Group]`
**Subject:** `Certification Request — Hóspede Club (API Key: 949f••••••••0126) — https://hospedeclub.com.br`

Hello APItude Certification Team,

We have completed our Hotelbeds (HBX Group) Hotels Booking API & Content API integration (including mTLS on `api-mtls.test.hotelbeds.com`) and would like to formally request our **Certification Process** to obtain **LIVE production credentials**.

Please find below all required information for the certification review:

### 1. Integration Workflow (Single Distribution Channel — B2C Website)
- **Channel:** B2C web platform (`https://hospedeclub.com.br`).
- **Standard booking sequence:**
  1. **Availability (`POST /hotel-api/1.0/hotels`)**: Called once per search with exact check-in/check-out dates, adult count, children count, and exact children ages (`paxes` with `type: "CH"` and `age`). Hotel details reuse the availability response without repeating Availability.
  2. **CheckRate (`POST /hotel-api/1.0/checkrates`)**: Called **only** when the selected rate has `rateType === "RECHECK"`. Rates with `rateType === "BOOKABLE"` proceed directly to booking without calling CheckRate or repeating Availability.
  3. **Rate Comments (`GET /hotel-content-api/1.0/types/ratecommentdetails`)**: Resolved for `rateCommentsId` (cached 7 days in PostgreSQL) and displayed clearly to the customer **before** terms acceptance and payment.
  4. **Booking Confirmation (`POST /hotel-api/1.0/bookings`)**: Executed with a **65-second timeout** (`>= 60s`) immediately after payment approval, using `Accept-Encoding: gzip` and mTLS.
  5. **Post-booking (`GET /hotel-api/1.0/bookings/{reference}` & `DELETE /hotel-api/1.0/bookings/{reference}`)**: Supported for booking status verification, cancellation simulation (`SIMULATION`), and real cancellation (`CANCELLATION`) inside the customer's "Minhas Reservas" area.
  6. **Voucher**: Generated automatically as a PDF (available immediately on screen, in "Minhas Reservas", and sent automatically via email). The voucher **does not display the reservation price** and includes the mandatory supplier payment clause (`Payable through <supplier.name>, acting as agent for the service operating company, details of which can be provided upon request. VAT: <supplier.vatNumber> Reference: <booking.reference>`), hotel details (name, address, category, destination, phone), guest names & children ages, dates, room/board types, cancellation policies, and rate comments.

### 2. Commercial Decisions & Scope
- **Destination focus:** Brazil (`countryCode=BR`).
- **Occupancy:** Single-room bookings (`rooms: 1`) per reservation, up to 8 adults, 4 children (6–17), and 4 infants (0–5), always sending exact ages on check-in date. Multi-room bookings are not currently offered on this B2C channel.
- **Eligible rates:** Only `AT_WEB` payment type, `BOOKABLE` / `RECHECK` rates, and non-packaging rates (`packaging !== true`). Opaque/packaging rates and `AT_HOTEL` rates are excluded.
- **Source market:** No specific `sourceMarket` override is sent in Availability requests.
- **Mandatory selling rates (`hotelMandatory: true`):** Strictly respected in display, installments, and server-side validation.
- **Cancellation policies:** Official HBX Group `cancellationPolicies` (all tiers, original currency, destination date/time/offset) are always displayed and take precedence. Our default agency policy is only used as fallback if a rate returns no supplier cancellation policies.

### 3. Content API Usage & Crawler (Item 5.5)
- We use **100% HBX Group Content API** (no third-party hotel content merged).
- Content is stored in PostgreSQL and refreshed weekly in production (`hotelbeds_catalog_sync`), with real-time fallback to `/hotel-content-api/1.0/hotels/{codes}/details` for newly added properties.
- Displayed content includes: all available hotel images, room images, descriptions, categories (stars, keys, apart-hotels, etc.), hotel phone, facilities (hiding `indYesOrNo: false` and labeling `indFee: true` as paid), points of interest with distances, and hotel remarks/issues.
- **Crawler (Section 5.5):** Could you please confirm with our Account Manager whether the FTP Crawler setup is required for our 100% HBX Content API B2C integration, and if so, share the onboarding details?

### 4. Certification URL & Test Access
- **URL:** `https://hospedeclub.com.br`
- **Test Account (already registered & active):**
  - **Email:** `[ex: certification@hospedeclub.com.br]`
  - **Password:** `[senha da conta de teste]`
  - *(International registration is also open for any country, including Spain, using Passport/National ID without requiring a Brazilian CPF or WhatsApp verification.)*
- **Test Payment Information (Mercado Pago Test Environment):**
  - **PIX Test (fastest — recommended for certification):** Select `PIX` → instant approval enabled in test mode (`test_payer@example.com` / `APRO`).
  - **Credit Card Test:** Card Number: `[número do cartão de teste Mercado Pago APRO]` | Cardholder: `APRO` | Expiry: `12/29` | CVV: `123` | Test Brazilian CPF (required by Mercado Pago Brazil acquirer): `[CPF válido de teste]`

### 5. Quick English Navigation Guide (Site is in Portuguese)
1. On the home page, search for a destination (e.g., `Rio de Janeiro`), select Check-in (`Entrada`), Check-out (`Saída`), Guests (`Hóspedes` — including children ages), and click **`Pesquisar`**.
2. Browse the paginated results (use filters on the left if desired) and click **`Ver Tarifas`** on any hotel.
3. Review hotel photos, description, facilities, points of interest, and room/board offers. Click **`Selecionar`** on a room rate.
4. Log in with the test account above (click **`Já sou Membro (Entrar)`**).
5. On Checkout, verify guest names, select payment method (`PIX` or `Cartão`), and click **`Conferir preço e condições da tarifa`**.
6. Review the confirmed total, official cancellation policies, and Rate Comments displayed in the highlighted box, check the terms acceptance box, and click **`Pagar com cartão e confirmar reserva`** (or **`Gerar Pix e confirmar reserva`**).
7. Once confirmed, click **`Baixar voucher PDF`** (also accessible anytime under **`Minha Conta` → `Minhas reservas`**, where you can also click **`Atualizar status`** or **`Cancelar reserva`**).

### 6. Suppliers Clarification
- Currently, **100% of live hotel searches and bookings on `https://hospedeclub.com.br` use HBX Group (Hotelbeds) inventory only**.

We have attached a sample PDF voucher generated from our test environment for your reference. Please let us know if you need any additional information or adjustments so we can complete certification and proceed to Step 6 (Live test booking & cancellation).

Best regards,
**[Seu Nome]**
Hóspede Club — `https://hospedeclub.com.br`
`contato@hospedeclub.com.br`
