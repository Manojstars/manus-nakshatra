# Design brief + brand — Manu's Nakshatra

Per Design/Build Master Prompt (brief first) and replica-design/brand (own identity, never AstroTalk's).

- Product in one sentence: a private daily-guidance and kundli app built only for Manu, replacing a marketplace with his own saved birth profile, journal and practice.
- Name: **Manu's Nakshatra** (provisional, private use only; formal name-clash/trademark check owed before any public launch, per standing rule). Sweep: no "AstroTalk" string, domain, colours, copy or images in the app.
- Primary action per screen: Today = "Check in" after reading guidance; Kundli = "Complete my profile" if incomplete; Tarot = "Draw"; Ask = "Ask"; Journal = "Save today's entry".
- Emotional tone: calm, sacred, precise — a temple at dawn meets a good dashboard. Not salesy, not fear-based.
- Palette direction (own family, OKLCH tokens, light + dark): deep indigo night, marigold gold accent, warm ivory surfaces, soft violet secondary; success/warning/error/focus tokens; body contrast ≥4.5:1 both themes. Dark theme is the hero (night sky), light theme is dawn ivory.
- Typography: Fraunces (display, sacred-editorial) + Manrope (text/UI), scale 12/14/16/20/28/40. No emoji as UI icons; inline SVG line icons (sun, moon, star, cards, numbers, chat, book).
- Imagery: CSS/SVG starfield and a drawn north-Indian kundli diamond chart; no stock photos, no expert faces.
- References for craft: Co–Star's restraint, The Pattern's personal tone, Linear's precision. Must NOT look like: AstroTalk's marketplace grid, generic purple-gradient SaaS, emoji-heavy horoscope spam.
- Audience/device: one user, Manu, mobile-first (390px) + desktop (1280px), Asia/Calcutta.
- States: empty (no profile → preview + onboarding), loading skeleton, success, error with next step, unknown-time partial chart, long names, keyboard focus visible, reduced-motion respected.
- Copy voice: short, warm, direct; "Your Moon is in Rohini" not "Unlock your destiny now". No exclamation spam, no dosha fear-selling.
- Three least-sure decisions (to surface to Manu): (1) name "Manu's Nakshatra" vs something simpler; (2) approximate chart math labelled honestly vs waiting for a real ephemeris backend; (3) Ask guide as reflective templates v1 vs wiring his FreeLLMAPI later for real conversation.
