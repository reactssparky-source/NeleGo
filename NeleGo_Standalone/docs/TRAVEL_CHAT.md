# NeleGo AI

Open **NeleGo AI** in the existing travel site. The built-in guide is available immediately. Choose Groq under **Reply mode** to send the current request, a short conversation window and the selected public guide evidence to Groq. The optional on-device and OpenAI modes from the original project remain available. Travel plans and commercial facts use the validated backend responses.

### Try a conversation

1. “Plan a three-day trip to Hampi, suggest nearby historical places and recommend affordable accommodation.”
2. “Replace the second destination.”
3. “Make the itinerary cheaper.”
4. “Show my itinerary.”

For a longer example, try “Plan a seven-day trip covering Mysuru, Kodagu, Hassan and Chikkamagaluru.” Expand the daily activities for the visiting order, overnight area and travel legs. “Compare Jog Falls and Abbey Falls” opens a comparison with seasons, access and nearby options.

### How an answer is built

1. Express validates the request and resolves the session or guest cookie.
2. The intent and retrieval modules identify multiple topics, recognise local and historic place names and extract dates, days, group size, interests, transport, accommodation and budget. Unrecognised phrasing can use Groq to propose labels from an allowlist.
3. PostgreSQL resolves relevant destination IDs, district records, operator stays, previously selected and saved places, preferences and the owner’s current itinerary. Only selected guide passages and trip candidates enter the model context.
4. Recommendations favour matching interests, requested districts, nearby options for short or cost-conscious trips, saved places and available accommodation types. Each recommendation includes reasons. Straight-line distance sorts nearby matches.
5. For road trips, the planner groups days by district. It uses a driving matrix to order district stops when available and geographical proximity when the routing service is unavailable. Each day discloses route data availability.
6. Groq returns passage IDs or arrays of stop keys. The server rejects unknown, duplicate and out-of-district selections, does the money arithmetic, verifies child stops against their parent guide and constructs the display JSON. A failed provider response falls back to the guide. New trips and edits use versioned writes to avoid losing concurrent changes.

### Memory and access

The server stores compact travel preferences, recently discussed place IDs and one current itinerary per guest or account. Signed-in users can resume on another device. Guest travel memory expires after 30 days of inactivity. On sign-in an existing account trip takes priority over an incoming guest trip. Guest bookmarks are unioned. A new conversation clears discussion context. The separate **Forget trip and preferences** command deletes travel memory for the current owner.

### Groq configuration

Create a project key in your account and place it in the server’s `.env` as `GROQ_API_KEY`. `GROQ_MODEL` defaults to `openai/gpt-oss-120b`. Keys stay on the Express server. The shared allowance is eight cloud-assisted turns per visitor per ten minutes and 100 per site per rolling 24 hours. A turn can use classification and response generation. [Groq keys](https://console.groq.com/keys) · [Model documentation](https://console.groq.com/docs/model/openai/gpt-oss-120b)

### Evidence and limits

The directory snapshots identify their sources and review dates. For stays with no approved dated quote, the assistant supplies operator or booking links and leaves commercial fields empty. Road estimates describe driving without current traffic. For public transport the assistant directs visitors to KSRTC or Indian Railways for the date-specific service. Requests about opening hours, entry fees, weather or accessibility use available guide notes and direct visitors to the operator when current data is missing.

The name index and relational type tables cover the current catalog. Future larger imports can replace the retrieval module with PostgreSQL full-text search without changing the public API.
