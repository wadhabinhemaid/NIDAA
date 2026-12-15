# NIDAA market study (draft, 15 December 2026)

Figures come from search-result excerpts, not opened pages. Verify each link before using a number on a slide.

## Problem and beneficiary
NIDAA targets visitors in Madinah who need help but cannot describe where they are or what they need in Arabic, and the responders who receive vague, unstructured requests.

- Visitor: international Umrah and tourist visitors, plus companions of elderly or less mobile visitors. Situations in the playbook: lost, mobility, medical, security.
- Responder: operations staff who triage by category and priority and need an approximate location.
- Today's gap (hypothesis to validate): the visitor cannot name their location or speak the local language, so the request reaches staff late and incomplete.

These pain points are hypotheses from the team playbook until consented interviews confirm them.

## Market context
| Indicator | Figure | Source |
| --- | --- | --- |
| Madinah visitors, 2024 | 18M+ (14.1M in 2023, 8.2M in 2022) | https://www.okaz.com.sa/local/na/2222563 |
| Madinah visitors, Q1 2025 | 6.45M, of which 4.41M from abroad | https://www.okaz.com.sa/local/na/2222563 |
| Madinah visitors, Q2 2025 | 3.767M, of which 2,102,425 from abroad (GASTAT) | https://saudigazette.com.sa/article/656738/SAUDI-ARABIA/Madinah-welcomes-over-37-million-visitors-in-Q2-2025 |
| Rawdah visitors, 2025 | 16M+; satisfaction 88% (57% in 2022) | https://saudigazette.com.sa/article/663446/saudi-arabia/makkah-ranks-5th-madinah-7th-among-worlds-top-cities-for-international-visitors-in-2025 |
| Saudi visitors, 2025 | 122M, about SR300B spending | https://gulfnews.com/business/tourism/saudi-arabia-attracts-122-million-tourists-1.500416382 |
| Saudi target, 2030 | 150M visits (70M international, 80M domestic) | https://www.arabnews.com/node/2605395 |
| Umrah pilgrims, 2024 | 35.7M, of which 16.9M international | https://gulfnews.com/business/tourism/saudi-arabia-bets-on-luxury-in-hotel-sector-as-nearly-150m-tourists-visit-1.500123250 |

Quote each figure as its source states it. Quarterly figures differ in definition (visitors versus arrivals), so do not sum them.

## Competitors and gap
| Player | What it does | Relevance |
| --- | --- | --- |
| Nusuk (Ministry of Hajj and Umrah) | 130+ services, 51M+ users, Nusuk AI for religious guidance, maps, permits, train booking. https://pep.gov.sa/en/news/984 | Far larger reach; competes for attention |
| Nusuk health and guide features | Awareness cards, health information, multilingual guide. https://gulfnews.com/world/gulf/saudi/saudi-arabia-nusuk-app-unveils-new-features-to-enhance-pilgrim-experience-in-mecca-and-medina-1.500039691 | Information, not a request-to-responder flow |
| Thailand Tourist Police "i lert u" | GPS, typed messages and photos to tourist police. https://www.bangkokpost.com/thailand/general/2536489/tourist-police-promote-i-lert-u-app-for-foreigners-in-trouble | Closest precedent |
| International SOS Assistance | Subscription travel-risk app, 8 languages. https://apps.apple.com/us/app/-/id465662561 | Paid model; not city-specific |
| Phrase and emergency-number apps (e.g. Universal Tourist) | Offline phrases and numbers. https://apps.apple.com/app/id1024543724 | Help talk, not locate or route |

Candidate differentiator: a photo of the surroundings gives an approximate landmark when GPS is unavailable, a multilingual request becomes a classified and prioritized report, and staff see it on one dashboard. I did not find Nusuk offering image-based location or a visitor-to-responder report flow; this is unverified until the team checks the app.

Sources disagree on Nusuk's languages (10 in a February 2025 report, 25 on Wikipedia); do not quote a number.

## Evidence still needed
- [ ] 3 to 5 short interviews with consent: visitor-facing hotel or tour staff, a pilgrim or tourist, a responder.
- [ ] Request-to-dashboard time from a real end-to-end run (research/ops_dashboard_test_log.md).
- [ ] Top-1 landmark accuracy and correct unknown rejection (M05).
- [ ] Classification results on 12+ requests (M01).
- [ ] Per-request AI cost from real API usage.
- [ ] Check Nusuk directly for image-based location or incident-report features.
