(function (global) {
  const LOCALE_KEY = "ticknote_locale";
  const SUPPORTED = ["en", "zh"];

  const dictionaries = {
    en: {
      // Common
      "brand.name": "TickNote Timeline",
      "nav.features": "Features",
      "nav.how": "How it works",
      "nav.public": "Public pages",
      "nav.download": "Download",
      "nav.login": "Log in",
      "nav.register": "Sign up free",
      "nav.auth": "Log in / Sign up",
      "nav.admin": "Admin",
      "nav.home": "Home",
      "nav.app": "Dashboard",
      "nav.mobile": "Phone editor",
      "nav.stats": "Stats",
      "nav.attachments": "Attachments",
      "nav.settings": "Settings",
      "nav.logout": "Log out",
      "nav.my_public": "My public page",
      "nav.learn": "About TickNote",
      "nav.guide": "Guide",
      "nav.home_intro": "Overview",
      "mobile.kicker": "Phone",
      "mobile.title": "Time blocks",
      "mobile.empty": "No blocks this day. Tap + to add one.",
      "mobile.add": "+",
      "mobile.edit": "Edit block",
      "mobile.new": "New block",
      "mobile.close": "Close",
      "mobile.note": "Title",
      "mobile.details": "Details",
      "mobile.started": "Started",
      "mobile.ended": "Ended",
      "mobile.overnight_hint": "Ends next day (overnight)",
      "mobile.minutes": "Minutes",
      "mobile.private": "Private",
      "mobile.save": "Save",
      "mobile.delete": "Delete",
      "mobile.saving": "Saving…",
      "mobile.saved": "Saved",
      "mobile.deleting": "Deleting…",
      "mobile.deleted": "Deleted",
      "mobile.loading": "Loading…",
      "mobile.delete_confirm":
        "Delete this time block? It will sync as deleted to your devices.",
      "mobile.invalid_time": "Please set valid start and end times.",
      "mobile.invalid_range": "End time must be after start time.",
      "mobile.day_meta": "{n} blocks · {mins} min",
      "lang.label": "Language",
      "lang.en": "English",
      "lang.zh": "中文",

      // Duration / shared UI
      "duration.minutes": "{n} min",
      "duration.hours": "{h} h",
      "duration.hours_minutes": "{h} h {m} min",
      "duration.days": "{d} d",
      "duration.days_hours": "{d} d {h} h",
      "duration.months": "{mo} mo",
      "duration.months_days": "{mo} mo {d} d",
      "duration.years": "{y} y",
      "duration.years_months": "{y} y {mo} mo",
      "common.no_data": "No data yet",
      "common.no_sessions": "No sessions yet",
      "common.no_search_results": "No matching results",
      "common.unnamed": "Untitled",
      "common.unknown_device": "Unknown device",
      "common.sessions_count": "{n} sessions",
      "common.sessions_filtered": "{shown} of {n} sessions",
      "common.private_badge": "Private",
      "common.dash": "—",

      // Summary cards
      "summary.total_time": "Total time",
      "summary.sessions": "Sessions",
      "summary.active_days": "Active days",
      "summary.avg_session": "Avg per session",

      // API errors
      "api.not_logged_in": "Not logged in",
      "api.session_expired": "Session expired",
      "api.username_invalid":
        "Username must be 2–32 characters (letters, numbers, Chinese, . _ -)",
      "api.password_invalid": "Password must be 6–72 characters",
      "api.username_taken": "Username is already taken",
      "api.bad_credentials": "Incorrect username or password",
      "api.public_not_found": "Public page not found or not enabled",
      "api.attachment_too_large": "Attachment must be 10MB or smaller",
      "api.attachment_missing": "Attachment not found",
      "api.attachment_invalid": "Invalid attachment",
      "api.server_error": "Server error",
      "api.request_failed": "Request failed ({status})",
      "common.image": "Image",

      // Landing
      "landing.title": "TickNote Timeline — Capture every minute",
      "landing.description":
        "TickNote is a lightweight desktop time tracker: 1-minute loop countdown, quick notes, cross-device sync, and optional public timeline pages.",
      "landing.kicker": "A one-minute instrument",
      "landing.hero_title": "Keep the minute.<br />Leave a note behind.",
      "landing.hero_body":
        "TickNote sits in a corner of the desk and loops a quiet 60-second countdown. Each round becomes a line on your timeline — synced across computers, reviewed on the web, and shared only when you decide.",
      "landing.live_minute": "{hh}:{mm}:{ss}  ·  this minute",
      "landing.ring_label": "this minute",
      "landing.og_title": "TickNote Timeline — Keep the minute",
      "landing.og_desc":
        "A quiet desktop countdown, a web timeline, and an optional public page. Sync on your terms.",
      "landing.cta_download": "Download for Windows & Mac",
      "landing.cta_start": "Get started",
      "landing.cta_app": "Open dashboard",
      "landing.cta_features": "See features",
      "landing.cta_power": "MCP & public URL",
      "landing.cta_ios_shortcut": "Install iOS Shortcut",
      "landing.download_title": "Download TickNote",
      "landing.download_sub":
        "Windows portable and macOS DMG. Sync with this website after you sign in.",
      "landing.tag_windows": "Windows",
      "landing.tag_mac": "macOS",
      "landing.tag_source": "Open source",
      "landing.tag_ios": "iOS",
      "landing.download_win_title": "TickNote.exe",
      "landing.download_win_body":
        "Latest portable build for Windows x64. Run it directly; pick a data folder on first launch.",
      "landing.download_win_btn": "Download TickNote.exe",
      "landing.download_mac_title": "TickNote for Mac",
      "landing.download_mac_body":
        "DMG for Apple Silicon and Intel. Prefer arm64 on M1/M2/M3/M4 Macs.",
      "landing.download_mac_arm_btn": "Download Apple Silicon",
      "landing.download_mac_intel_btn": "Download Intel",
      "landing.download_releases": "All releases",
      "landing.power_title": "Three doors that unlock the rest",
      "landing.power_sub":
        "A public page, an MCP endpoint, and an iOS Shortcut that posts time blocks to <code>/api/sessions/quick</code> — same account, same timeline.",
      "landing.power_url_title": "One public URL",
      "landing.power_url_body":
        "Turn sharing on in Settings. Your page is always <code>/username/public</code> — ready to bookmark, embed, or send.",
      "landing.power_url_examples": "See examples",
      "landing.power_mcp_title": "MCP for your AI",
      "landing.power_mcp_body":
        "Mint a token once. Point Cursor (or any MCP client) at <code>/mcp</code> and let the model query your stats and notes.",
      "landing.power_mcp_guide": "MCP setup snippet",
      "landing.copy_mcp": "Copy MCP URL",
      "landing.power_ios_title": "Shortcuts → timeline",
      "landing.power_ios_body":
        "Open the Apple-signed <code>.shortcut</code> on iPhone, add it, paste your MCP token, then it <code>POST</code>s to <code>/api/sessions/quick</code>.",
      "landing.ios_shortcut_download": "Download .shortcut",
      "landing.ios_shortcut_help": "Setup notes",
      "landing.download_src_title": "GitHub",
      "landing.download_src_body":
        "Source code, issues, and release notes live on GitHub.",
      "landing.download_src_btn": "View repository",
      "landing.meta_users": "registered users",
      "landing.meta_sessions": "synced sessions",
      "landing.meta_public": "public pages",
      "landing.preview_title": "Time stats · 2 PM",
      "landing.preview_controls": "Min Pin Lock Top",
      "landing.preview_row1_note": "Fixed a few UI issues",
      "landing.preview_row2_note": "Reviewed next week’s report",
      "landing.preview_row3_note": "Synced to Timeline cloud",
      "landing.preview_mins": "{n} min",
      "landing.preview_mins_8_8": "8.8 min",
      "landing.preview_mins_4_5": "4.5 min",
      "landing.preview_mins_6_4": "6.4 min",
      "landing.preview_hint":
        "Desktop records time; the website handles sync, stats, and public pages.",
      "landing.features_title": "Built for quick notes",
      "landing.features_sub": "Stays out of your way, but ready when you need it.",
      "landing.tag_desktop": "Desktop",
      "landing.tag_stats": "Stats",
      "landing.tag_sync": "Sync",
      "landing.tag_public": "Public",
      "landing.tag_portable": "Portable",
      "landing.tag_web": "Web",
      "landing.tag_mcp": "MCP",
      "landing.f1_title": "1-minute loop countdown",
      "landing.f1_body":
        "One round per minute—great for Pomodoro variants, short focus, or simply asking “what am I doing this minute?”",
      "landing.f2_title": "Hourly timeline view",
      "landing.f2_body":
        "Fill or skip blank slots; mini mode, always-on-top, lock, and opacity controls included.",
      "landing.f3_title": "Two-way multi-device merge",
      "landing.f3_body":
        "Work PC and laptop each keep notes; sign in once and they pull then push, merging by update time.",
      "landing.f4_title": "Optional public page",
      "landing.f4_body":
        "When enabled, visit <code>/username/public</code> to see the stats and recent sessions you choose to share.",
      "landing.f5_title": "Choose your data folder",
      "landing.f5_body":
        "Pick a data directory on first launch, or use a portable install to carry settings between machines.",
      "landing.f6_title": "Dashboard & settings",
      "landing.f6_body":
        "On the web: streak, a twenty-week rhythm map, search, edit, attachments, and CSV or JSON export.",
      "landing.f7_title": "Timeline API for AI",
      "landing.f7_body":
        "Create a token in Settings, then connect <code>/mcp</code> to Cursor and similar clients to query stats and notes.",
      "landing.how_title": "Three steps to start",
      "landing.how_sub": "After signing up, enter the sync URL in the desktop app.",
      "landing.step1_title": "1. Create an account",
      "landing.step1_body":
        "Sign up free here—your username also becomes your public page path.",
      "landing.step2_title": "2. Sign in on desktop",
      "landing.step2_body":
        "Open TickNote → Settings → Sync, enter the server URL, and log in with the same account.",
      "landing.step3_title": "3. Go public when ready",
      "landing.step3_body":
        "In website Settings, turn on the public switch and share <code>/your-username/public</code>.",
      "landing.public_title": "Public page examples",
      "landing.public_sub":
        "Users who enabled sharing appear here (off by default—privacy first).",
      "landing.public_cta": "Open public settings",
      "landing.footer_tagline": "TickNote Timeline · Time tracking & sync",
      "landing.empty_public_title": "No public pages yet",
      "landing.empty_public_body":
        "Sign in, open Settings, and turn on the public switch—your page will show up here.",
      "landing.user_timeline": "{name}'s timeline",
      "landing.user_bio_default": "This user enabled a public timeline.",
      "landing.load_error_title": "Could not load",
      "landing.load_error_body": "Please try again later.",
      "landing.score_title": "Twenty-four doors in a day",
      "landing.score_sub":
        "Bars show real synced minutes by hour of day (non-private notes, China time). The accent mark is the hour you are in now.",
      "landing.score_hour_tip": "{hh}:00 · {mins} min",
      "landing.platforms_title": "One account, several doors",
      "landing.platforms_sub": "Record on the desktop. Read, edit, and export on the web.",
      "landing.p_win_title": "Windows, portable",
      "landing.p_win_body":
        "TickNote.exe runs without an installer. On first launch, choose the folder that holds your notes.",
      "landing.p_mac_title": "macOS, Apple Silicon & Intel",
      "landing.p_mac_body":
        "DMG builds for arm64 and x64. Unsigned for now — right-click Open the first time if Gatekeeper blocks it.",
      "landing.p_web_title": "Web dashboard",
      "landing.p_web_body":
        "Any browser, including your phone. Search the timeline, edit a block, and see the shape of the week.",
      "landing.p_share_title": "Public, if you ask",
      "landing.p_share_body":
        "Off by default. Turn it on in Settings and the address is /your-name/public. A single session can stay private.",
      "landing.p_mcp_title": "An API for your AI",
      "landing.p_mcp_body":
        "Settings can mint a token. Point Cursor or a similar client at /mcp when you want a model to read your timeline.",
      "landing.guide_band_title": "A short field guide",
      "landing.guide_band_body":
        "Install, sync URL, privacy rules, and the MCP snippet — written in one place.",
      "landing.guide_cta": "Open the guide",
      "landing.copy_url": "Copy sync URL",
      "landing.copied": "Copied",
      "landing.faq_title": "Before you install",
      "landing.faq_sub": "Short answers. The guide has the rest.",
      "landing.faq_q1": "Does it need an installer?",
      "landing.faq_a1":
        "No. On Windows download TickNote.exe and run it. On Mac open the DMG and drag TickNote to Applications (right-click Open once if blocked). First launch asks where to keep your data.",
      "landing.faq_q2": "Where do the notes live?",
      "landing.faq_a2":
        "In the folder you choose. After you sign in, this website merges devices by update time. The desktop copy remains yours.",
      "landing.faq_q3": "Is the public page on by default?",
      "landing.faq_a3":
        "No. Nothing is public until you turn the switch on. You can also mark one session private so it never appears there.",
      "landing.faq_q4": "Can an AI read my notes?",
      "landing.faq_a4":
        "Only after you create a token in Settings and connect a client yourself. No token, no channel.",
      "landing.faq_q5": "Can I use it on a phone?",
      "landing.faq_a5":
        "Open the dashboard in the phone browser to review and edit. The minute-by-minute capture is the desktop app’s job.",

      // Login
      "login.title": "Log in · TickNote Timeline",
      "login.heading": "Log in",
      "login.sub": "Sign in to view sync stats and manage your public page.",
      "login.register_heading": "Sign up",
      "login.register_sub":
        "Create an account to sync from desktop and set up a public page.",
      "login.username": "Username",
      "login.password": "Password",
      "login.show_password": "Show password",
      "login.hide_password": "Hide password",
      "login.submit": "Log in",
      "login.create": "Create account",
      "login.register_btn": "Create an account",
      "login.to_login": "Already have an account? Log in",
      "login.hint":
        "Desktop sync URL:",
      "login.aside_kicker": "Sync address",
      "login.aside_title": "The same minute, on every machine.",
      "login.aside_body":
        "In the desktop app open Settings → Sync, paste the address, and sign in with this account.",

      // App / dashboard
      "app.title": "Dashboard · TickNote Timeline",
      "app.heading": "Dashboard",
      "app.refresh": "Refresh",
      "app.account_settings": "Account settings",
      "app.days_title": "By day (recent)",
      "app.hours_title": "Distribution by hour",
      "app.devices_title": "Devices",
      "app.recent_title": "Recent sessions",
      "app.welcome": "Signed in as {name}",
      "app.insight_today": "Today",
      "app.insight_week": "This week",
      "app.insight_streak": "Streak",
      "app.insight_streak_value": "{n} days",
      "app.insight_peak": "Busiest hour",
      "app.insight_peak_value": "{h}:00 · {m}",
      "app.insight_range_total": "Range total",
      "app.open_stats": "Open detailed stats",
      "app.range_all": "All",
      "app.range_today": "Today",
      "app.range_7": "7 days",
      "app.range_30": "30 days",
      "app.heatmap_title": "Rhythm",
      "app.heatmap_caption": "Twenty weeks. Darker days hold more minutes. Click a day to open it.",
      "app.heat_less": "Less",
      "app.heat_more": "More",
      "app.heat_tip": "{date} · {time}",
      "app.day_filter": "Showing {date}",
      "app.day_clear": "Clear day",
      "app.export_csv": "Export CSV",
      "app.export_json": "Export JSON",
      "app.export_empty": "Nothing to export in this view.",
      "app.export_done": "Exported {n} sessions.",
      "app.stats_fold": "Statistics",
      "insight.title": "Stats · TickNote Timeline",
      "insight.heading": "Detailed stats",
      "insight.sub":
        "Pick a range, filter by device or tag, and read totals and rhythm.",
      "insight.back_app": "Back to dashboard",
      "insight.preset_today": "Today",
      "insight.preset_week": "This week",
      "insight.preset_month": "This month",
      "insight.preset_year": "This year",
      "insight.preset_all": "All",
      "insight.preset_custom": "Custom",
      "insight.from": "From",
      "insight.to": "To",
      "insight.device": "Device",
      "insight.device_all": "All devices",
      "insight.tag": "Tag",
      "insight.tag_all": "All tags",
      "insight.include_private": "Include private",
      "insight.cal_hint":
        "Click a day for that day. Click another day to set a range.",
      "insight.cal_title": "{y}-{m}",
      "insight.dow_mon": "Mon",
      "insight.dow_tue": "Tue",
      "insight.dow_wed": "Wed",
      "insight.dow_thu": "Thu",
      "insight.dow_fri": "Fri",
      "insight.dow_sat": "Sat",
      "insight.dow_sun": "Sun",
      "insight.kpi_total": "Total time",
      "insight.kpi_per_day": "Per active day",
      "insight.heat_title": "Year rhythm",
      "insight.heat_caption":
        "One year of days. Darker means more minutes. Click a day to focus it.",
      "insight.matrix_title": "Week × hour",
      "insight.matrix_caption": "Where time clusters inside the selected range.",
      "insight.by_tag": "By tag",
      "insight.by_device": "By device",
      "insight.by_month": "By month",
      "insight.by_hour": "By hour",
      "insight.by_day": "Recent days",
      "insight.untagged": "(untagged)",
      "insight.export_title": "Export selection",
      "insight.export_hint": "Exports whatever matches the current filters.",
      "app.search_label": "Search sessions",
      "app.search_ph": "Search title, details, device…",
      "app.detail_hint": "Click a session to open the editor dialog.",
      "app.detail_kicker": "Session detail",
      "app.detail_close": "Close",
      "app.detail_note": "Title",
      "app.detail_tags": "Tags",
      "app.detail_tags_ph": "#tag or #parent/child",
      "app.detail_tags_empty": "No tags yet",
      "app.detail_started": "Started",
      "app.detail_ended": "Ended",
      "app.detail_minutes": "Minutes",
      "app.detail_device": "Device",
      "app.detail_private": "Private session",
      "app.detail_private_hint": "Hidden from your public page when enabled.",
      "app.detail_body": "Details",
      "app.detail_body_ph": "Write more about this time block…",
      "app.detail_attachments": "Attachments",
      "app.detail_add_file": "Add file",
      "app.detail_paste_hint":
        "Paste or drop images/files here — changes save instantly.",
      "app.detail_save": "Save",
      "app.detail_saving": "Saving…",
      "app.detail_saved": "Saved",
      "app.detail_delete": "Delete",
      "app.detail_deleting": "Deleting…",
      "app.detail_deleted": "Deleted",
      "app.detail_delete_confirm":
        "Delete this time block? It will sync as deleted to your devices.",
      "app.detail_no_files": "No attachments yet.",
      "app.detail_open_file": "Open",
      "app.detail_remove_file": "Remove",

      // Attachments index
      "attachments.title": "Attachments · TickNote Timeline",
      "attachments.heading": "Attachment index",
      "attachments.sub": "Browse every file linked to your timeline sessions.",
      "attachments.search_label": "Search attachments",
      "attachments.search_ph": "Search file name or session title…",
      "attachments.loading": "Loading attachments…",
      "attachments.empty": "No attachments yet.",
      "attachments.count": "{shown} of {n} files",
      "attachments.day_count": "{n} files",
      "attachments.unknown_day": "Unknown date",
      "attachments.filter_time": "Time",
      "attachments.filter_size": "Size",
      "attachments.filter_type": "Type",
      "attachments.time_all": "All",
      "attachments.time_today": "Today",
      "attachments.time_7d": "7 days",
      "attachments.time_30d": "30 days",
      "attachments.size_all": "All",
      "attachments.size_small": "<100KB",
      "attachments.size_medium": "100KB–1MB",
      "attachments.size_large": ">1MB",
      "attachments.type_all": "All",
      "attachments.type_image": "Images",
      "attachments.type_doc": "Documents",
      "attachments.type_other": "Other",
      "attachments.open_settings": "Settings",
      "attachments.user_settings_aria": "Signed in as {name}. Open settings",

      "admin.title": "Admin · TickNote Timeline",
      "admin.heading": "Administration",
      "admin.sub":
        "Only the admin account can manage users and inspect all synced data. Passwords are stored hashed and can only be reset.",
      "admin.refresh": "Refresh",
      "admin.users": "Users",
      "admin.overview_users": "Users",
      "admin.overview_sessions": "Sessions",
      "admin.overview_minutes": "Total minutes",
      "admin.overview_public": "Public pages",
      "admin.col_user": "Account",
      "admin.col_sessions": "Sessions",
      "admin.col_minutes": "Minutes",
      "admin.col_updated": "Last update",
      "admin.col_public": "Public",
      "admin.open": "Open",
      "admin.badge_admin": "Admin",
      "admin.detail_title": "User detail",
      "admin.username": "Username",
      "admin.display_name": "Display name",
      "admin.password_new": "New password",
      "admin.password_hint":
        "Leave blank to keep the current password. Plaintext passwords cannot be viewed.",
      "admin.bio": "Bio",
      "admin.is_public": "Public page",
      "admin.save": "Save user",
      "admin.delete": "Delete user",
      "admin.delete_confirm":
        "Delete this user and all of their sessions? This cannot be undone.",
      "admin.sessions_title": "Sessions ({n})",
      "admin.empty_sessions": "No sessions",
      "admin.saved": "Saved",
      "admin.forbidden": "Admin access required",
      "admin.yes": "Yes",
      "admin.no": "No",

      // Settings
      "settings.title": "Settings · TickNote Timeline",
      "settings.heading": "Account settings",
      "settings.sub":
        "Manage your profile and whether your timeline page is public.",
      "settings.tab_profile": "Profile",
      "settings.tab_public": "Public page",
      "settings.tab_tags": "Tags",
      "settings.tab_mcp": "MCP",
      "settings.tab_language": "Language",
      "settings.tags_section": "Tag hierarchy",
      "settings.tags_hint":
        "Nest tags by choosing a parent. Renames rewrite matching session paths.",
      "settings.tags_new_ph": "New tag",
      "settings.tags_add": "Add",
      "settings.tags_empty": "No tags yet — add one above.",
      "settings.tags_no_parent": "No parent",
      "settings.tags_delete": "Delete",
      "settings.tags_saving": "Saving…",
      "settings.tags_saved": "Saved (updated {n} sessions)",
      "settings.language_section": "Language",
      "settings.language_hint": "Applies to the website UI. Saved in this browser.",
      "settings.profile": "Profile",
      "settings.username": "Username",
      "settings.display_name": "Display name",
      "settings.display_name_ph": "e.g. Alex",
      "settings.avatar": "Avatar",
      "settings.avatar_hint":
        "JPEG / PNG / WebP / GIF, up to 2MB. Shown on your public page.",
      "settings.avatar_upload": "Upload",
      "settings.avatar_clear": "Remove",
      "settings.avatar_updated": "Avatar updated",
      "settings.avatar_removed": "Avatar removed",
      "settings.avatar_link": "Avatar link",
      "settings.avatar_link_ph": "https://…",
      "settings.avatar_link_hint":
        "Optional. When set, clicking the avatar on your public page opens this URL.",
      "api.avatar_invalid": "Avatar must be a JPEG, PNG, WebP, or GIF under 2MB",
      "settings.bio": "Public subtitle",
      "settings.bio_ph":
        "Shown under your public page title. Leave empty to hide.",
      "settings.bio_hint":
        "This line appears under the title on your public page. Leave blank to hide it.",
      "settings.public_section": "Public page",
      "settings.show_devices": "Show device names",
      "settings.show_devices_hint":
        "When off, device labels and the device chart are hidden on the public page.",
      "settings.show_devices_title": "Show devices on public page",
      "settings.public_toggle": "Make my page public",
      "settings.public_toggle_hint":
        "When on, anyone can view your stats and recent sessions via the link below.",
      "settings.public_toggle_title": "Public visibility",
      "settings.public_title_label": "Public page title",
      "settings.public_title_ph": "e.g. Alex’s work timeline",
      "settings.sensitive_label": "Sensitive words",
      "settings.sensitive_ph":
        "One word/phrase per line (or comma-separated). Masked with * on the public page.",
      "settings.sensitive_hint":
        "Only affects the public page and public MCP reads. Your own login/MCP still sees originals. Mark a session Private in the dashboard or desktop app to hide it entirely.",
      "settings.public_url": "Public URL:",
      "settings.mcp_section": "MCP access",
      "settings.mcp_hint":
        "For Cursor and other AI clients to read your timeline. Endpoint:",
      "settings.mcp_none": "No long-lived token yet",
      "settings.mcp_enabled":
        "Long-lived MCP token enabled (shown only once when created)",
      "settings.mcp_rotate": "Generate / rotate token",
      "settings.mcp_revoke": "Revoke token",
      "settings.mcp_copy": "Copy config",
      "settings.mcp_token_once": "New token (copy and save now): {token}",
      "settings.mcp_copied": "Config copied to clipboard",
      "settings.mcp_copy_failed": "Copy failed—please select the text manually",
      "settings.mcp_token_placeholder": "<your MCP token>",
      "settings.saved": "Saved",
      "settings.save": "Save settings",
      "settings.back": "Back to dashboard",

      // Public page
      "public.title": "Public timeline · TickNote Timeline",
      "public.loading": "Loading public page…",
      "public.days_title": "Recent days",
      "public.hours_title": "Hourly distribution",
      "public.devices_title": "Devices",
      "public.recent_title": "Recent sessions",
      "public.chip": "Public timeline",
      "public.default_title": "{name}'s timeline",
      "public.default_bio": "This user shared their time records.",
      "public.not_found_title": "Page not found",
      "public.not_found_body": "Public URLs look like /username/public",
      "public.error_title": "Unable to open public page",
      "public.back_home": "Back to home",

      "guide.title": "Guide · TickNote Timeline",
      "guide.kicker": "Field guide",
      "guide.heading": "How the minute moves",
      "guide.lead":
        "TickNote is a portable Windows countdown that writes one line per round. This website keeps the merged timeline, the files, and the switch that decides what strangers can see.",
      "guide.toc_label": "On this page",
      "guide.toc_loop": "The loop",
      "guide.toc_install": "Install",
      "guide.toc_sync": "Sync",
      "guide.toc_web": "On the web",
      "guide.toc_privacy": "Privacy",
      "guide.toc_mcp": "AI clients",
      "guide.toc_keys": "Keys",
      "guide.loop_title": "The one-minute loop",
      "guide.loop_body":
        "The desktop window counts down 60 seconds and starts again. Press Enter to close the round, write what you were doing, and open the next minute. A crash still tries to keep the last block. Mini mode, always-on-top, lock, and opacity are there so the window can stay in a corner without taking the desk.",
      "guide.install_title": "Install without installing",
      "guide.install_body":
        "Download TickNote.exe and run it. There is no setup wizard. The first launch asks for a data folder — pick one you can find again, or keep the app on a portable drive. Release notes and other builds live on GitHub.",
      "guide.sync_title": "Create an account, then sign the desktop in",
      "guide.sync_body":
        "Register on this website. Your username is also the path of a public page, if you ever turn that on. On the desktop: Settings → Sync. Server URL: https://timeline.wangyang.wiki. Use the same username and password. Each machine keeps its own notes, then pull and push merge by update time.",
      "guide.web_title": "Read the day on the website",
      "guide.web_body":
        "The dashboard shows today, this week (Monday to today), your streak, and the hour that usually holds the most time. The rhythm map covers twenty weeks — click a day to list only that day, or use All / Today / 7 days / 30 days. Search with the box, or press /. Click a row to edit the title, times, privacy flag, notes, and files. Paste or drop images onto the editor. Attachments has its own index. Export CSV or JSON of whatever the current view is showing.",
      "guide.privacy_title": "What other people can see",
      "guide.privacy_body":
        "The public page is off until you enable it in Settings. The address will be /your-username/public. A session marked Private is left out entirely. Sensitive words are masked only on the public page and on public MCP reads — your own login still shows the original text. Device names can be hidden from the public page without hiding them from you.",
      "guide.mcp_title": "Let an AI client read the timeline",
      "guide.mcp_body":
        "In Settings → MCP, generate a token and copy it once. Endpoint: https://timeline.wangyang.wiki/mcp. Send Authorization: Bearer and the token. Tools include ticknote_whoami, ticknote_summary, ticknote_list_sessions, ticknote_search_notes, ticknote_public_profile, ticknote_update_settings, and ticknote_mcp_token. Revoke the token when you are done with that client.",
      "guide.keys_title": "Keys on the website",
      "guide.keys_body":
        "/ focuses the session search when you are not already typing. Esc closes the session editor and saves what changed. Language and the light or dark theme are remembered in this browser.",
    },
    zh: {
      "brand.name": "TickNote Timeline",
      "nav.features": "功能",
      "nav.how": "怎么用",
      "nav.public": "公开主页",
      "nav.download": "下载",
      "nav.login": "登录",
      "nav.register": "免费注册",
      "nav.auth": "登录 / 注册",
      "nav.admin": "管理",
      "nav.home": "首页",
      "nav.app": "控制台",
      "nav.mobile": "手机编辑",
      "nav.stats": "统计",
      "nav.attachments": "附件",
      "nav.settings": "设置",
      "nav.logout": "退出",
      "nav.my_public": "我的公开页",
      "nav.learn": "了解 TickNote",
      "nav.guide": "指南",
      "nav.home_intro": "首页介绍",
      "mobile.kicker": "手机",
      "mobile.title": "时间块",
      "mobile.empty": "这一天还没有记录。点右下角 + 新增。",
      "mobile.add": "+",
      "mobile.edit": "编辑时间块",
      "mobile.new": "新建时间块",
      "mobile.close": "关闭",
      "mobile.note": "标题",
      "mobile.details": "备注",
      "mobile.started": "开始",
      "mobile.ended": "结束",
      "mobile.overnight_hint": "跨夜到次日结束",
      "mobile.minutes": "分钟",
      "mobile.private": "私密",
      "mobile.save": "保存",
      "mobile.delete": "删除",
      "mobile.saving": "保存中…",
      "mobile.saved": "已保存",
      "mobile.deleting": "删除中…",
      "mobile.deleted": "已删除",
      "mobile.loading": "加载中…",
      "mobile.delete_confirm":
        "删除这条时间记录？将以已删除状态同步到你的设备。",
      "mobile.invalid_time": "请填写有效的开始和结束时间。",
      "mobile.invalid_range": "结束时间必须晚于开始时间。",
      "mobile.day_meta": "{n} 条 · {mins} 分钟",
      "lang.label": "语言",
      "lang.en": "English",
      "lang.zh": "中文",

      "duration.minutes": "{n}分",
      "duration.hours": "{h}小时",
      "duration.hours_minutes": "{h}小时{m}分",
      "duration.days": "{d}天",
      "duration.days_hours": "{d}天{h}小时",
      "duration.months": "{mo}个月",
      "duration.months_days": "{mo}个月{d}天",
      "duration.years": "{y}年",
      "duration.years_months": "{y}年{mo}个月",
      "common.no_data": "暂无数据",
      "common.no_sessions": "暂无记录",
      "common.no_search_results": "没有匹配的结果",
      "common.unnamed": "未命名",
      "common.unknown_device": "未知设备",
      "common.sessions_count": "{n} 条",
      "common.sessions_filtered": "显示 {shown} / 共 {n} 条",
      "common.private_badge": "私密",
      "common.dash": "—",

      "summary.total_time": "总时长",
      "summary.sessions": "记录数",
      "summary.active_days": "活跃天数",
      "summary.avg_session": "平均每条",

      "api.not_logged_in": "未登录",
      "api.session_expired": "登录已失效",
      "api.username_invalid": "用户名需 2-32 位（字母/数字/中文/._-）",
      "api.password_invalid": "密码需 6-72 位",
      "api.username_taken": "用户名已被占用",
      "api.bad_credentials": "用户名或密码错误",
      "api.public_not_found": "公开主页不存在或未开启",
      "api.attachment_too_large": "附件不能超过 10MB",
      "api.attachment_missing": "附件不存在",
      "api.attachment_invalid": "附件无效",
      "api.server_error": "服务器错误",
      "api.request_failed": "请求失败 ({status})",
      "common.image": "图片",

      "landing.title": "TickNote Timeline — 把每一分钟记下来",
      "landing.description":
        "TickNote 是轻量桌面时间记录工具：1 分钟循环倒计时、随手笔记、跨设备同步，并支持公开时间线主页。",
      "landing.kicker": "一分钟的仪器",
      "landing.hero_title": "留住这一分钟。<br />顺便写下你在做什么。",
      "landing.hero_body":
        "TickNote 停在桌面角落，以 60 秒为一轮。每一轮落成时间线上的一行：电脑之间同步，网站上回顾、搜索、导出；公开与否，由你决定。",
      "landing.live_minute": "{hh}:{mm}:{ss}  ·  这一分钟",
      "landing.ring_label": "本分钟",
      "landing.og_title": "TickNote Timeline — 留住这一分钟",
      "landing.og_desc":
        "安静的桌面倒计时、网站上的时间线，以及一张可选的公开页。同步与否，你说了算。",
      "landing.cta_download": "下载 Windows / Mac 版",
      "landing.cta_start": "开始使用",
      "landing.cta_app": "打开控制台",
      "landing.cta_features": "了解功能",
      "landing.cta_power": "MCP 与公开页",
      "landing.cta_ios_shortcut": "安装 iOS 快捷指令",
      "landing.download_title": "下载 TickNote",
      "landing.download_sub":
        "Windows 便携版与 macOS DMG。注册登录后即可与本站同步。",
      "landing.tag_windows": "Windows",
      "landing.tag_mac": "macOS",
      "landing.tag_source": "开源",
      "landing.tag_ios": "iOS",
      "landing.download_win_title": "TickNote.exe",
      "landing.download_win_body":
        "最新 Windows x64 便携版。直接运行，首次启动可选择数据目录。",
      "landing.download_win_btn": "下载 TickNote.exe",
      "landing.download_mac_title": "TickNote for Mac",
      "landing.download_mac_body":
        "提供 Apple Silicon 与 Intel 的 DMG。M 系列芯片请选 arm64。",
      "landing.download_mac_arm_btn": "下载 Apple Silicon",
      "landing.download_mac_intel_btn": "下载 Intel",
      "landing.download_releases": "全部版本",
      "landing.power_title": "三扇门，打开后半程能力",
      "landing.power_sub":
        "公开页、MCP 端点，以及把时间块推到 <code>/api/sessions/quick</code> 的 iOS 快捷指令——同一账号，同一条时间线。",
      "landing.power_url_title": "公开页一址即达",
      "landing.power_url_body":
        "在设置里打开公开开关。地址永远是 <code>/用户名/public</code>，可收藏、可嵌入、可转发。",
      "landing.power_url_examples": "看示例",
      "landing.power_mcp_title": "把时间线交给 AI",
      "landing.power_mcp_body":
        "生成一次令牌，把 Cursor（或任意 MCP 客户端）接到 <code>/mcp</code>，即可查询统计与备注。",
      "landing.power_mcp_guide": "查看 MCP 配置片段",
      "landing.copy_mcp": "复制 MCP 地址",
      "landing.power_ios_title": "快捷指令 → 时间线",
      "landing.power_ios_body":
        "在 iPhone 打开已签名的 <code>.shortcut</code>，添加后粘贴 MCP 令牌，即可 <code>POST</code> 到 <code>/api/sessions/quick</code>。",
      "landing.ios_shortcut_download": "下载 .shortcut",
      "landing.ios_shortcut_help": "安装说明",
      "landing.download_src_title": "GitHub",
      "landing.download_src_body": "源码、议题与更新说明都在 GitHub。",
      "landing.download_src_btn": "打开仓库",
      "landing.meta_users": "注册用户",
      "landing.meta_sessions": "同步记录",
      "landing.meta_public": "公开主页",
      "landing.preview_title": "时间统计 · 14 点",
      "landing.preview_controls": "迷 机 固 顶",
      "landing.preview_row1_note": "又挑了几个界面问题",
      "landing.preview_row2_note": "看了下周报表和进度表",
      "landing.preview_row3_note": "同步到 Timeline 云端",
      "landing.preview_mins": "{n}分",
      "landing.preview_mins_8_8": "8.8分",
      "landing.preview_mins_4_5": "4.5分",
      "landing.preview_mins_6_4": "6.4分",
      "landing.preview_hint":
        "桌面端负责记录，网站负责同步、统计与公开主页。",
      "landing.features_title": "为「随手记」做的功能",
      "landing.features_sub": "不打扰工作流，但关键时够用。",
      "landing.tag_desktop": "桌面端",
      "landing.tag_stats": "统计",
      "landing.tag_sync": "同步",
      "landing.tag_public": "公开",
      "landing.tag_portable": "便携",
      "landing.tag_web": "网页",
      "landing.tag_mcp": "MCP",
      "landing.f1_title": "1 分钟循环倒计时",
      "landing.f1_body":
        "每分钟一轮，适合番茄变体、短时专注，或只是提醒自己「这一分钟在做什么」。",
      "landing.f2_title": "按小时查看时间线",
      "landing.f2_body":
        "空白时段可补记或忽略；支持迷你模式、置顶、锁定与透明度调节。",
      "landing.f3_title": "多设备双向合并",
      "landing.f3_body":
        "公司电脑与笔记本各自写备注，登录同一账号后自动拉取再推送，冲突按更新时间合并。",
      "landing.f4_title": "可选公开主页",
      "landing.f4_body":
        "开启后，访问 <code>/用户名/public</code> 即可查看你愿意公开的统计与近期记录。",
      "landing.f5_title": "数据目录自选",
      "landing.f5_body":
        "首次启动可选数据文件夹，也支持便携安装，方便在多台机器间带走配置。",
      "landing.f6_title": "控制台与设置",
      "landing.f6_body":
        "网站上可以看连续天数、二十周节奏图，搜索、修改、管理附件，并导出 CSV 或 JSON。",
      "landing.f7_title": "给 AI 用的时间线接口",
      "landing.f7_body":
        "在设置里生成令牌后，可把 <code>/mcp</code> 接到 Cursor 等客户端，查询统计与备注。",
      "landing.how_title": "三步开始",
      "landing.how_sub": "注册账号后，桌面端填入同步地址即可。",
      "landing.step1_title": "1. 注册账号",
      "landing.step1_body":
        "在本站免费注册，用户名稍后也会用于公开主页地址。",
      "landing.step2_title": "2. 桌面端登录",
      "landing.step2_body":
        "打开 TickNote → 设置 → 同步，填写服务器地址并登录同一账号。",
      "landing.step3_title": "3. 需要时公开",
      "landing.step3_body":
        "在网站「设置」打开公开开关，分享 <code>/你的用户名/public</code>。",
      "landing.public_title": "公开主页示例",
      "landing.public_sub":
        "已开启公开的用户会出现在这里（默认关闭，隐私优先）。",
      "landing.public_cta": "去设置公开",
      "landing.footer_tagline": "TickNote Timeline · 时间记录与同步",
      "landing.empty_public_title": "还没有公开主页",
      "landing.empty_public_body":
        "登录后到「设置」打开公开开关，你的主页会出现在这里。",
      "landing.user_timeline": "{name} 的时间线",
      "landing.user_bio_default": "这位用户开启了公开时间线。",
      "landing.load_error_title": "暂时无法加载",
      "landing.load_error_body": "请稍后再试。",
      "landing.score_title": "一天有二十四扇门",
      "landing.score_sub":
        "柱高来自全站已同步的非私密记录，按小时汇总（北京时间）。强调色标出你此刻所在的那一小时。",
      "landing.score_hour_tip": "{hh}:00 · {mins} 分钟",
      "landing.platforms_title": "一个账号，几扇门",
      "landing.platforms_sub": "在桌面记录。在网站上回看、修改、导出。",
      "landing.p_win_title": "Windows 便携版",
      "landing.p_win_body":
        "TickNote.exe 不用安装。第一次打开时，选择存放记录的文件夹。",
      "landing.p_mac_title": "macOS（Apple Silicon / Intel）",
      "landing.p_mac_body":
        "提供 arm64 与 x64 的 DMG。当前未公证，若系统拦截可右键「打开」一次。",
      "landing.p_web_title": "网页控制台",
      "landing.p_web_body":
        "任何浏览器，包括手机。搜索时间线、修改一段记录、看这一周的形状。",
      "landing.p_share_title": "公开，要你开口",
      "landing.p_share_body":
        "默认关闭。在设置里打开后，地址是 /你的名字/public。单条记录仍可标为私密。",
      "landing.p_mcp_title": "给自己的 AI 留的接口",
      "landing.p_mcp_body":
        "设置里可以生成令牌。需要时，再把 Cursor 等客户端接到 /mcp。",
      "landing.guide_band_title": "一份简短的现场指南",
      "landing.guide_band_body":
        "安装、同步地址、隐私规则和 MCP 片段，写在同一页。",
      "landing.guide_cta": "打开指南",
      "landing.copy_url": "复制同步地址",
      "landing.copied": "已复制",
      "landing.faq_title": "安装之前",
      "landing.faq_sub": "短回答。其余在指南里。",
      "landing.faq_q1": "需要安装程序吗？",
      "landing.faq_a1":
        "不用。Windows 下载 TickNote.exe 直接运行；Mac 打开 DMG 拖到「应用程序」（若被拦截可右键打开一次）。第一次会问数据放在哪个文件夹。",
      "landing.faq_q2": "记录存在哪里？",
      "landing.faq_a2":
        "在你选的文件夹里。登录同步后，本站按更新时间合并多台设备。桌面上的那一份仍然是你的。",
      "landing.faq_q3": "公开页默认开着吗？",
      "landing.faq_a3":
        "不开。你亲自打开开关之前，别人看不到。单条记录还可以标成私密，完全不出现在公开页。",
      "landing.faq_q4": "AI 能读到我的备注吗？",
      "landing.faq_a4":
        "只有你在设置里生成令牌，并自己接到客户端之后。不生成，就没有这条通道。",
      "landing.faq_q5": "手机上能用吗？",
      "landing.faq_a5":
        "用手机浏览器打开控制台即可回看和修改。一分钟一分钟的记录，仍由桌面端负责。",

      "login.title": "登录 · TickNote Timeline",
      "login.heading": "登录",
      "login.sub": "登录后可查看同步统计，并管理公开主页。",
      "login.register_heading": "注册",
      "login.register_sub":
        "创建账号后即可在桌面端登录同步，并设置公开主页。",
      "login.username": "用户名",
      "login.password": "密码",
      "login.show_password": "显示密码",
      "login.hide_password": "隐藏密码",
      "login.submit": "登录",
      "login.create": "创建账号",
      "login.register_btn": "注册账号",
      "login.to_login": "已有账号？去登录",
      "login.hint": "桌面端同步地址请填写：",
      "login.aside_kicker": "同步地址",
      "login.aside_title": "同一分钟，每一台电脑。",
      "login.aside_body":
        "在桌面端打开「设置 → 同步」，贴上这个地址，再用这个账号登录。",

      "app.title": "控制台 · TickNote Timeline",
      "app.heading": "控制台",
      "app.refresh": "刷新",
      "app.account_settings": "账号设置",
      "app.days_title": "按天（最近）",
      "app.hours_title": "一天中的分布（小时）",
      "app.devices_title": "设备",
      "app.recent_title": "最近记录",
      "app.welcome": "已登录：{name}",
      "app.insight_today": "今天",
      "app.insight_week": "本周",
      "app.insight_streak": "连续",
      "app.insight_streak_value": "{n} 天",
      "app.insight_peak": "最忙的一小时",
      "app.insight_peak_value": "{h}:00 · {m}",
      "app.insight_range_total": "范围总时长",
      "app.open_stats": "打开详细统计",
      "app.range_all": "全部",
      "app.range_today": "今天",
      "app.range_7": "7 天",
      "app.range_30": "30 天",
      "app.heatmap_title": "节奏",
      "app.heatmap_caption": "二十周。颜色越深，这一天的分钟越多。点击某一天只看当天。",
      "app.heat_less": "少",
      "app.heat_more": "多",
      "app.heat_tip": "{date} · {time}",
      "app.day_filter": "正在看 {date}",
      "app.day_clear": "清除日期",
      "app.export_csv": "导出 CSV",
      "app.export_json": "导出 JSON",
      "app.export_empty": "当前视图没有可导出的记录。",
      "app.export_done": "已导出 {n} 条记录。",
      "app.stats_fold": "统计",
      "insight.title": "统计 · TickNote Timeline",
      "insight.heading": "详细统计",
      "insight.sub": "选范围、筛设备或标签，查看总时长与节奏。",
      "insight.back_app": "返回控制台",
      "insight.preset_today": "今天",
      "insight.preset_week": "本周",
      "insight.preset_month": "本月",
      "insight.preset_year": "本年",
      "insight.preset_all": "全部",
      "insight.preset_custom": "自定义",
      "insight.from": "从",
      "insight.to": "到",
      "insight.device": "设备",
      "insight.device_all": "全部设备",
      "insight.tag": "标签",
      "insight.tag_all": "全部标签",
      "insight.include_private": "包含私密",
      "insight.cal_hint": "点一天看当天；再点另一天设为区间。",
      "insight.cal_title": "{y}-{m}",
      "insight.dow_mon": "一",
      "insight.dow_tue": "二",
      "insight.dow_wed": "三",
      "insight.dow_thu": "四",
      "insight.dow_fri": "五",
      "insight.dow_sat": "六",
      "insight.dow_sun": "日",
      "insight.kpi_total": "总时长",
      "insight.kpi_per_day": "活跃日均",
      "insight.heat_title": "年度节奏",
      "insight.heat_caption":
        "一整年按天着色。越深分钟越多。点击某天可聚焦。",
      "insight.matrix_title": "周 × 小时",
      "insight.matrix_caption": "当前范围内时间落在一周里的哪一段。",
      "insight.by_tag": "按标签",
      "insight.by_device": "按设备",
      "insight.by_month": "按月",
      "insight.by_hour": "按小时",
      "insight.by_day": "近几日",
      "insight.untagged": "（无标签）",
      "insight.export_title": "导出当前筛选",
      "insight.export_hint": "导出与当前筛选条件匹配的记录。",
      "app.search_label": "搜索记录",
      "app.search_ph": "搜索标题、备注、设备…",
      "app.detail_hint": "点击一条记录，在对话框中编辑备注与附件。",
      "app.detail_kicker": "记录详情",
      "app.detail_close": "关闭",
      "app.detail_note": "标题",
      "app.detail_tags": "标签",
      "app.detail_tags_ph": "#标签 或 #父/子",
      "app.detail_tags_empty": "还没有标签",
      "app.detail_started": "开始时间",
      "app.detail_ended": "结束时间",
      "app.detail_minutes": "分钟数",
      "app.detail_device": "设备",
      "app.detail_private": "私密记录",
      "app.detail_private_hint": "开启后不会出现在公开页。",
      "app.detail_body": "详细备注",
      "app.detail_body_ph": "把这段时间写成一篇短记录…",
      "app.detail_attachments": "附件",
      "app.detail_add_file": "添加文件",
      "app.detail_paste_hint": "可直接粘贴或拖入图片/文件，修改会自动保存。",
      "app.detail_save": "保存",
      "app.detail_saving": "保存中…",
      "app.detail_saved": "已保存",
      "app.detail_delete": "删除",
      "app.detail_deleting": "删除中…",
      "app.detail_deleted": "已删除",
      "app.detail_delete_confirm":
        "删除这条时间记录？将以已删除状态同步到你的设备。",
      "app.detail_no_files": "还没有附件。",
      "app.detail_open_file": "打开",
      "app.detail_remove_file": "移除",

      "attachments.title": "附件 · TickNote Timeline",
      "attachments.heading": "附件索引",
      "attachments.sub": "浏览时间线记录里关联的全部文件。",
      "attachments.search_label": "搜索附件",
      "attachments.search_ph": "搜索文件名或记录标题…",
      "attachments.loading": "正在加载附件…",
      "attachments.empty": "还没有附件。",
      "attachments.count": "显示 {shown} / 共 {n} 个文件",
      "attachments.day_count": "{n} 个文件",
      "attachments.unknown_day": "未知日期",
      "attachments.filter_time": "时间",
      "attachments.filter_size": "大小",
      "attachments.filter_type": "类型",
      "attachments.time_all": "全部",
      "attachments.time_today": "今天",
      "attachments.time_7d": "近 7 天",
      "attachments.time_30d": "近 30 天",
      "attachments.size_all": "全部",
      "attachments.size_small": "<100KB",
      "attachments.size_medium": "100KB–1MB",
      "attachments.size_large": ">1MB",
      "attachments.type_all": "全部",
      "attachments.type_image": "图片",
      "attachments.type_doc": "文档",
      "attachments.type_other": "其他",
      "attachments.open_settings": "设置",
      "attachments.user_settings_aria": "已登录：{name}，打开设置",

      "admin.title": "管理 · TickNote Timeline",
      "admin.heading": "系统管理",
      "admin.sub":
        "仅 admin 账号可管理用户并查看全站数据。密码以哈希存储，只能重置，无法回看明文。",
      "admin.refresh": "刷新",
      "admin.users": "用户列表",
      "admin.overview_users": "用户数",
      "admin.overview_sessions": "记录数",
      "admin.overview_minutes": "总分钟",
      "admin.overview_public": "公开主页",
      "admin.col_user": "账号",
      "admin.col_sessions": "记录",
      "admin.col_minutes": "分钟",
      "admin.col_updated": "最近更新",
      "admin.col_public": "公开",
      "admin.open": "查看",
      "admin.badge_admin": "管理员",
      "admin.detail_title": "用户详情",
      "admin.username": "用户名",
      "admin.display_name": "显示名称",
      "admin.password_new": "新密码",
      "admin.password_hint": "留空则不改密码。系统不保存明文，无法查看原密码。",
      "admin.bio": "简介",
      "admin.is_public": "公开主页",
      "admin.save": "保存用户",
      "admin.delete": "删除用户",
      "admin.delete_confirm": "确定删除该用户及其全部记录？此操作不可恢复。",
      "admin.sessions_title": "记录（{n}）",
      "admin.empty_sessions": "暂无记录",
      "admin.saved": "已保存",
      "admin.forbidden": "需要管理员权限",
      "admin.yes": "是",
      "admin.no": "否",

      "settings.title": "设置 · TickNote Timeline",
      "settings.heading": "账号设置",
      "settings.sub": "管理展示信息，以及是否公开你的时间线主页。",
      "settings.tab_profile": "资料",
      "settings.tab_public": "公开页",
      "settings.tab_tags": "标签",
      "settings.tab_mcp": "MCP",
      "settings.tab_language": "语言",
      "settings.tags_section": "标签层级",
      "settings.tags_hint":
        "设置父标签即可嵌套。重命名会同步改写相关记录上的路径。",
      "settings.tags_new_ph": "新标签",
      "settings.tags_add": "添加",
      "settings.tags_empty": "还没有标签 — 在上方添加。",
      "settings.tags_no_parent": "无父级",
      "settings.tags_delete": "删除",
      "settings.tags_saving": "保存中…",
      "settings.tags_saved": "已保存（更新了 {n} 条记录）",
      "settings.language_section": "语言",
      "settings.language_hint": "应用于网站界面，保存在本浏览器。",
      "settings.profile": "基本资料",
      "settings.username": "用户名",
      "settings.display_name": "显示名称",
      "settings.display_name_ph": "例如：小王",
      "settings.avatar": "头像",
      "settings.avatar_hint": "支持 JPEG / PNG / WebP / GIF，最大 2MB，会显示在公开页。",
      "settings.avatar_upload": "上传头像",
      "settings.avatar_clear": "清除头像",
      "settings.avatar_updated": "头像已更新",
      "settings.avatar_removed": "头像已清除",
      "settings.avatar_link": "头像链接",
      "settings.avatar_link_ph": "https://…",
      "settings.avatar_link_hint": "可选。填写后，公开页点击头像会打开该链接。",
      "api.avatar_invalid": "头像需为 JPEG/PNG/WebP/GIF，且不超过 2MB",
      "settings.bio": "公开页副标题",
      "settings.bio_ph": "显示在公开页标题下方；留空则不显示",
      "settings.bio_hint": "会出现在公开页标题下面。留空则隐藏。",
      "settings.public_section": "公开主页",
      "settings.show_devices": "显示设备名称",
      "settings.show_devices_hint":
        "关闭后，公开页不显示设备标签与设备统计条。",
      "settings.show_devices_title": "公开页是否显示设备",
      "settings.public_toggle": "公开我的主页",
      "settings.public_toggle_hint":
        "开启后，任何人可通过下方链接查看统计与近期记录。",
      "settings.public_toggle_title": "是否公开",
      "settings.public_title_label": "公开页标题",
      "settings.public_title_ph": "例如：小王的工作时间线",
      "settings.sensitive_label": "敏感词",
      "settings.sensitive_ph":
        "每行一个词/短语（也可用逗号分隔）。公开网页里会替换成 *。",
      "settings.sensitive_hint":
        "只影响公开网页和公开 MCP 读取；你自己登录/MCP 仍看原文。单条记录可在控制台或桌面端设为「私密」以完全不展示。",
      "settings.public_url": "公开地址：",
      "settings.mcp_section": "MCP 接入",
      "settings.mcp_hint": "供 Cursor 等 AI 客户端读取你的时间线。端点：",
      "settings.mcp_none": "尚未生成长期令牌",
      "settings.mcp_enabled":
        "已启用长期 MCP 令牌（令牌本身仅在生成时显示一次）",
      "settings.mcp_rotate": "生成 / 轮换令牌",
      "settings.mcp_revoke": "作废令牌",
      "settings.mcp_copy": "复制配置",
      "settings.mcp_token_once": "新令牌（请立即复制保存）：{token}",
      "settings.mcp_copied": "配置已复制到剪贴板",
      "settings.mcp_copy_failed": "复制失败，请手动选择文本",
      "settings.mcp_token_placeholder": "<你的 MCP 令牌>",
      "settings.saved": "已保存",
      "settings.save": "保存设置",
      "settings.back": "返回控制台",

      "public.title": "公开时间线 · TickNote Timeline",
      "public.loading": "正在加载公开主页…",
      "public.days_title": "最近按天",
      "public.hours_title": "小时分布",
      "public.devices_title": "设备",
      "public.recent_title": "近期记录",
      "public.chip": "公开时间线",
      "public.default_title": "{name} 的时间线",
      "public.default_bio": "这位用户分享了自己的时间记录。",
      "public.not_found_title": "页面不存在",
      "public.not_found_body": "公开地址格式为 /用户名/public",
      "public.error_title": "无法打开公开主页",
      "public.back_home": "返回首页",

      "guide.title": "指南 · TickNote Timeline",
      "guide.kicker": "现场指南",
      "guide.heading": "这一分钟怎样走动",
      "guide.lead":
        "TickNote 是一个便携的 Windows 倒计时：每一轮写下一行。这个网站保存合并后的时间线、附件，以及「陌生人能看到什么」的开关。",
      "guide.toc_label": "本页目录",
      "guide.toc_loop": "循环",
      "guide.toc_install": "安装",
      "guide.toc_sync": "同步",
      "guide.toc_web": "在网站上",
      "guide.toc_privacy": "隐私",
      "guide.toc_mcp": "AI 客户端",
      "guide.toc_keys": "按键",
      "guide.loop_title": "一分钟的循环",
      "guide.loop_body":
        "桌面窗口倒数 60 秒，然后重新开始。按回车结束这一轮，写下你在做什么，并打开下一分钟。异常退出也会尽量留下最后一段。迷你模式、置顶、锁定和透明度，是为了让窗口停在角落，而不占住整张桌子。",
      "guide.install_title": "不用安装程序",
      "guide.install_body":
        "下载 TickNote.exe 直接运行，没有安装向导。第一次会请你选一个数据文件夹——选一个以后找得到的位置，或者把程序放在移动盘上。发行说明和其他构建在 GitHub。",
      "guide.sync_title": "先注册，再让桌面端登录",
      "guide.sync_body":
        "在本站注册。用户名也会成为公开页路径，前提是你以后打开那个开关。桌面端：设置 → 同步。服务器地址：https://timeline.wangyang.wiki。使用同一个用户名和密码。每台电脑各自保留记录，拉取再推送，按更新时间合并。",
      "guide.web_title": "在网站上读这一天",
      "guide.web_body":
        "控制台显示今天、本周（周一至今天）、连续天数，以及通常最忙的那一小时。节奏图覆盖二十周——点击某一天只看当天，或用全部 / 今天 / 7 天 / 30 天。用搜索框，或按 /。点击一行可改标题、时间、私密标记、备注和文件。图片可以直接粘贴或拖进编辑器。附件有单独的索引。导出 CSV 或 JSON，范围就是当前视图。",
      "guide.privacy_title": "别人能看到什么",
      "guide.privacy_body":
        "公开页在你于设置中打开之前一直关闭。地址将是 /你的用户名/public。标为私密的记录会整段缺席。敏感词只在公开页和公开的 MCP 读取里被遮住——你自己登录时仍看到原文。设备名可以从公开页藏起来，而不从你自己的控制台消失。",
      "guide.mcp_title": "让 AI 客户端读取时间线",
      "guide.mcp_body":
        "在设置 → MCP 里生成令牌，它只完整显示一次。端点：https://timeline.wangyang.wiki/mcp。请求头带上 Authorization: Bearer 和令牌。工具包括 ticknote_whoami、ticknote_summary、ticknote_list_sessions、ticknote_search_notes、ticknote_public_profile、ticknote_update_settings、ticknote_mcp_token。不再使用某个客户端时，撤销令牌。",
      "guide.keys_title": "网站上的按键",
      "guide.keys_body":
        "没有在输入时，按 / 会聚焦记录搜索。Esc 关闭记录编辑器，并保存已改动的内容。语言和浅色或深色主题记在这台浏览器里。",
    },
  };

  function normalizeLocale(value) {
    const raw = String(value || "").trim().toLowerCase();
    if (raw.startsWith("zh")) return "zh";
    if (raw.startsWith("en")) return "en";
    return SUPPORTED.includes(raw) ? raw : "en";
  }

  function getLocale() {
    try {
      return normalizeLocale(localStorage.getItem(LOCALE_KEY) || "en");
    } catch {
      return "en";
    }
  }

  function setLocale(locale) {
    const next = normalizeLocale(locale);
    try {
      localStorage.setItem(LOCALE_KEY, next);
    } catch {
      /* ignore */
    }
    if (typeof document !== "undefined") {
      document.documentElement.lang = next === "zh" ? "zh-CN" : "en";
    }
    return next;
  }

  function interpolate(template, vars) {
    if (!vars) return template;
    return String(template).replace(/\{(\w+)\}/g, (_, key) =>
      vars[key] == null ? "" : String(vars[key])
    );
  }

  function t(key, vars) {
    const locale = getLocale();
    const dict = dictionaries[locale] || dictionaries.en;
    const fallback = dictionaries.en;
    const template = dict[key] ?? fallback[key] ?? key;
    return interpolate(template, vars);
  }

  function applyAttr(el, attrName, key) {
    if (!key) return;
    const value = t(key);
    if (attrName === "text") {
      el.textContent = value;
      return;
    }
    if (attrName === "html") {
      el.innerHTML = value;
      return;
    }
    el.setAttribute(attrName, value);
  }

  function applyI18n(root) {
    const scope =
      root && typeof root.querySelectorAll === "function" ? root : document;

    scope.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (!key) return;
      if (el.tagName === "META") {
        el.setAttribute("content", t(key));
      } else if (el.tagName === "TITLE") {
        el.textContent = t(key);
        if (el.ownerDocument) el.ownerDocument.title = t(key);
      } else {
        el.textContent = t(key);
      }
    });

    scope.querySelectorAll("[data-i18n-html]").forEach((el) => {
      applyAttr(el, "html", el.getAttribute("data-i18n-html"));
    });

    scope.querySelectorAll("[data-i18n-title]").forEach((el) => {
      applyAttr(el, "title", el.getAttribute("data-i18n-title"));
    });

    scope.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      applyAttr(el, "placeholder", el.getAttribute("data-i18n-placeholder"));
    });

    scope.querySelectorAll("[data-i18n-aria]").forEach((el) => {
      applyAttr(el, "aria-label", el.getAttribute("data-i18n-aria"));
    });

    scope.querySelectorAll("[data-locale-select]").forEach((el) => {
      if (el.tagName === "SELECT") el.value = getLocale();
    });

    scope.querySelectorAll("[data-locale-label]").forEach((el) => {
      el.textContent = getLocale() === "zh" ? "中文" : "EN";
    });
  }

  function emitLocaleChange() {
    applyI18n();
    global.dispatchEvent(
      new CustomEvent("ticknote:localechange", {
        detail: { locale: getLocale() },
      })
    );
  }

  function wireLocaleControls(root) {
    const scope =
      root && typeof root.querySelectorAll === "function" ? root : document;
    scope.querySelectorAll("[data-locale-select]").forEach((el) => {
      if (el.dataset.i18nBound) return;
      el.dataset.i18nBound = "1";
      el.value = getLocale();
      el.addEventListener("change", () => {
        setLocale(el.value);
        emitLocaleChange();
      });
    });
    scope.querySelectorAll("[data-locale-toggle]").forEach((el) => {
      if (el.dataset.i18nBound) return;
      el.dataset.i18nBound = "1";
      el.addEventListener("click", () => {
        setLocale(getLocale() === "zh" ? "en" : "zh");
        emitLocaleChange();
      });
    });
  }

  // Initialize default storage + html lang
  setLocale(getLocale());

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => {
        applyI18n();
        wireLocaleControls();
      });
    } else {
      applyI18n();
      wireLocaleControls();
    }
  }

  global.TickNoteI18n = {
    LOCALE_KEY,
    dictionaries,
    getLocale,
    setLocale,
    t,
    applyI18n,
    wireLocaleControls,
  };
})(typeof window !== "undefined" ? window : globalThis);
