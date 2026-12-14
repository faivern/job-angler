# Job Angler development TODO — completed in 1.3.0

## 1. Experience filter for new graduates · Highest priority

The experience filter reads titles and descriptions. The new-graduate profile starts at zero and includes positions asking for up to three years.

- [x] Rank jobs requiring no experience first. Recognize graduate, trainee and junior roles in Swedish and English, including *nyexaminerad*, *nyutexaminerad* and *ingen erfarenhet krävs*.
- [x] Keep jobs asking for one to three years. Rank preferred experience (*meriterande*) above a hard minimum (*krav*) when the roles are otherwise comparable. Show which requirement Job Angler found.
- [x] Hide senior roles even when the listing gives no number. Exclude minimum requirements above three years, including four years and all five-plus requirements. For a range such as 2–5 years, use the lower bound. A senior title still takes precedence.
- [x] Separate professional experience from degree length, employment duration and unrelated numbers. Avoid treating “work with senior engineers” as a senior position.
- [x] Keep unclear or missing requirements in an optional **Experience unknown** view. Never assume a missing description means zero years.
- [x] Apply the saved preference to existing listings, new fetches, match counts, notifications and assistant searches. Preserve saved jobs, applications, notes and drafts. Let other users adjust their experience range.
- [x] Test Swedish and English postings. Verify graduate roles appear first, a three-year requirement stays visible, and senior or four-plus-year minimums never trigger an alert for this profile.

## 2. Expand Swedish public-sector coverage

- [x] Audit existing sources before adding any. Skatteverket already has a direct Varbi board. CSN and Konsumentverket now have direct feeds alongside Platsbanken.
- [x] Expand to more Swedish government agencies. Prefer official career pages or public recruitment feeds. Clearly label Platsbanken fallbacks and any gaps.
- [x] Cover every Swedish municipality (*kommun*), including those using *stad* in their names. Check against a current official municipality directory and record the coverage method and last successful refresh for each one.
- [x] Deduplicate sources and vacancies across direct feeds and Platsbanken. Test refresh speed, failure handling and duplicate alerts at nationwide scale.
- [x] Keep IT, software development and cybersecurity preferences active across the new sources and apply the experience filter above.
