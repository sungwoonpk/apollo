# Strings Inventory (J6.4)

Generated from packages/shared/src/strings.ts, the single source of user-facing copy (A5).
Use this for the C10/C18 tone review (sentence case, no corporate filler, present tense).

Regenerate with `pnpm strings:inventory` after changing strings.ts.

Total user-facing strings: 834 (725 literal, 109 templated)

| key | copy |
|-----|------|
| `app.name` | "Apollo" |
| `app.close` | "Close" |
| `app.moreInfo` | "More information" |
| `app.tray.open` | "Open Apollo" |
| `app.tray.chat` | "Open chat" |
| `app.tray.quickCapture` | "Quick capture" |
| `app.tray.settings` | "Settings…" |
| `app.tray.mute` | "Mute microphone" |
| `app.tray.unmute` | "Unmute microphone" |
| `app.tray.quit` | "Quit Apollo" |
| `toolActivityGeneric` | "Working…" |
| `toolActivity` | _(template, 1 arg)_ |
| `errors.KEY_MISSING` | _(template, 1 arg)_ |
| `errors.KEY_INVALID` | _(template, 1 arg)_ |
| `errors.RATE_LIMITED` | "That service is busy right now. I'll be ready to retry in a moment." |
| `errors.CAPABILITY_OFF` | _(template, 1 arg)_ |
| `errors.ACCOUNT_NOT_CONNECTED` | "Connect your Google account in Settings > Customize to use email." |
| `errors.OFFLINE` | _(template, 2 args)_ |
| `errors.STT_DOWN` | "My hearing is acting up. You can keep typing to me." |
| `errors.TTS_DOWN` | "I lost my voice for a moment; I'll answer as text and cards until it's back." |
| `errors.LLM_DOWN` | "My brain's connection is down. Timers, notes, and your calendar still work locally." |
| `errors.OFFLINE_ONLY` | "I can't help with that one without the full assistant. Right now I can add events and reminders, save notes and to-dos, do quick math, convert units, tell the time in other cities, and show your day." |
| `errors.TOOL_FAIL` | _(template, 1 arg)_ |
| `errors.TIMEOUT` | "That was taking too long, so I stopped it." |
| `errors.CANCELED` | "" |
| `errors.INTERNAL` | "Something went wrong on my end. Mind trying that again?" |
| `errors.THROTTLED` | "That was too many requests at once. Give me a second." |
| `errors.REAUTH_NEEDED` | "I need you to reconnect your Google account in Settings > Customize." |
| `errors.DB_CORRUPT` | "Your data file was damaged. I restored your most recent backup and kept the damaged copy aside." |
| `errors.DISK_FULL` | "I can't save right now, your disk may be full. Free up some space and try again." |
| `errors.AUTH_REQUIRED` | "Sign in to use Apollo’s assistant. Timers, notes, and your calendar keep working offline." |
| `errors.QUOTA_EXCEEDED` | "You've used this period's requests. Your plan resets soon, and local features keep working." |
| `confirm.ask` | _(template, 1 arg)_ |
| `confirm.askShort` | "Send it?" |
| `confirm.askBatch` | _(template, 1 arg)_ |
| `confirm.approve` | "Approve" |
| `confirm.approveAll` | "Approve all" |
| `confirm.denyAll` | "Deny all" |
| `confirm.deny` | "Deny" |
| `confirm.canceled` | "Canceled." |
| `confirm.denied` | "Okay, I won't." |
| `confirm.expired` | "That confirmation expired, so I did nothing." |
| `confirm.superseded` | "Replaced by a newer request." |
| `confirm.cancelWindow` | _(template, 1 arg)_ |
| `confirm.cancelNow` | "Cancel" |
| `confirm.emailSummary` | _(template, 2 args)_ |
| `confirm.taintWarning` | _(template, 1 arg)_ |
| `gcal.title` | "Google Calendar" |
| `gcal.connecting` | "Connecting…" |
| `gcal.connectError` | "Couldn't connect to Google. Check that this build has a Google client set up, then try again." |
| `gcal.reauthNeeded` | "Google signed Apollo out of your calendar. Reconnect to keep syncing." |
| `gcal.chooseCalendars` | "Choose calendars to sync" |
| `gcal.direction` | "Sync direction" |
| `gcal.readOnly` | "Read-only" |
| `gcal.twoWay` | "Two-way" |
| `gcal.syncNow` | "Sync now" |
| `gcal.lastSync` | _(template, 1 arg)_ |
| `gcal.neverSynced` | "Not synced yet" |
| `gcal.syncing` | "Syncing…" |
| `gcal.syncError` | "Sync error. Showing your last local copy." |
| `gcal.syncRejected` | "Google refused a change. It is saved here, and Apollo will try it again." |
| `gcal.disconnect` | "Disconnect" |
| `gcal.disconnectPrompt` | "Keep a local copy of synced events?" |
| `gcal.keepLocal` | "Keep as local" |
| `gcal.removeAll` | "Remove them" |
| `gcal.cancel` | "Cancel" |
| `gcal.conflict.title` | "This event changed in two places" |
| `gcal.conflict.mine` | "Your version" |
| `gcal.conflict.theirs` | "Google version" |
| `gcal.conflict.keepMine` | "Keep mine" |
| `gcal.conflict.keepTheirs` | "Keep theirs" |
| `gcal.conflict.keepBoth` | "Keep both" |
| `gcal.conflict.resolved` | "Resolved." |
| `shortcuts.title` | "Keyboard Shortcuts" |
| `shortcuts.scopes.Global` | "Global" |
| `shortcuts.scopes.Workspace` | "Workspace" |
| `shortcuts.scopes.Calendar` | "Calendar" |
| `shortcuts.scopes.Notes` | "Notes" |
| `shortcuts.scopes.Voice` | "Voice" |
| `orbControls.cancel` | "Cancel" |
| `orbControls.stop` | "Stop" |
| `orbControls.skip` | "Skip" |
| `orbControls.replay` | "Replay" |
| `orbControls.progress` | _(template, 2 args)_ |
| `orbControls.openChat` | "Open chat" |
| `orbControls.openApollo` | "Open Apollo" |
| `orbControls.moveLeft` | "Move to the left" |
| `orbControls.moveRight` | "Move to the right" |
| `cards.dismiss` | "Dismiss" |
| `cards.feelsLike` | _(template, 1 arg)_ |
| `cards.open` | "Open" |
| `cards.preview` | "Preview" |
| `cards.copy` | "Copy" |
| `cards.copyIcs` | "Copy as ICS" |
| `cards.copied` | "Copied" |
| `cards.delete` | "Delete" |
| `cards.holdToDelete` | "Hold to delete" |
| `cards.edit` | "Edit" |
| `cards.cancel` | "Cancel" |
| `cards.send` | "Send" |
| `cards.loadImages` | _(template, 1 arg)_ |
| `cards.moreEvents` | _(template, 1 arg)_ |
| `cards.to` | "To" |
| `cards.subject` | "Subject" |
| `cards.unread` | "Unread" |
| `cards.today` | "Today" |
| `cards.tomorrow` | "Tomorrow" |
| `cards.allDay` | "All day" |
| `spoken.timerSet` | _(template, 1 arg)_ |
| `spoken.timerDone` | _(template, 1 arg)_ |
| `spoken.timerCanceled` | "Timer canceled." |
| `spoken.alarmFired` | _(template, 1 arg)_ |
| `spoken.reminderFired` | _(template, 1 arg)_ |
| `spoken.timeNow` | _(template, 1 arg)_ |
| `spoken.dateToday` | _(template, 1 arg)_ |
| `spoken.appOpened` | _(template, 1 arg)_ |
| `spoken.newsOpened` | _(template, 1 arg)_ |
| `spoken.newsNone` | "Ask me for the news first, then I can open a story." |
| `spoken.newsNotFound` | "I couldn't find that story in the news I showed you." |
| `spoken.appNotFound` | _(template, 1 arg)_ |
| `spoken.volumeSet` | _(template, 1 arg)_ |
| `spoken.muted` | "Muted. Tap the orb when you need me." |
| `spoken.unmuted` | "I'm listening again." |
| `spoken.stoppedTalking` | "Okay." |
| `spoken.undone` | _(template, 1 arg)_ |
| `spoken.nothingToUndo` | "There is nothing to undo in this conversation." |
| `spoken.nothingToRepeat` | "I haven't said anything yet." |
| `spoken.newConversation` | "Starting fresh." |
| `spoken.whileAway` | _(template, 1 arg)_ |
| `spoken.briefIntro` | "Here is your brief." |
| `spoken.listItemAdded` | _(template, 1 arg)_ |
| `spoken.listEmpty` | "Your list is empty." |
| `spoken.weatherNow` | _(template, 3 args)_ |
| `spoken.weatherForecast` | _(template, 5 args)_ |
| `spoken.weatherNoHome` | "I don't have a home location yet. Set one in Settings, under Profile." |
| `onboarding.welcomeTitle` | "Meet Apollo" |
| `onboarding.welcomeBody` | "Your own AI Assistant. Ask anything." |
| `onboarding.permissionsTitle` | "Permissions" |
| `onboarding.permissionMic` | "Microphone" |
| `onboarding.permissionAccessibility` | "Accessibility" |
| `onboarding.permissionsBody` | "Apollo needs the microphone to hear you, and accessibility to see the active window." |
| `onboarding.signedInAs` | _(template, 1 arg)_ |
| `onboarding.keysTitle` | "Set Up the Assistant" |
| `onboarding.keysBody` | "This build runs on your own machine. Setup lives in Settings and can wait. Notes, calendar, timers, and reminders work right now." |
| `onboarding.next` | "Next" |
| `onboarding.back` | "Back" |
| `onboarding.skip` | "Skip" |
| `onboarding.done` | "Finish" |
| `onboarding.test` | "Test" |
| `onboarding.profileTitle` | "About You" |
| `onboarding.profileName` | "Name *" |
| `onboarding.profileHome` | "Location" |
| `onboarding.profileHomeInfo` | "Used for the weather where you are, your time zone, and news from your country. You can leave it empty." |
| `onboarding.profileNameMissing` | "Please enter your name to continue." |
| `onboarding.wakeTitle` | "Voice Activation" |
| `onboarding.wakeBody` | _(template, 1 arg)_ |
| `onboarding.wakeToggle` | "Enable wake word" |
| `onboarding.doneTitle` | _(template, 1 arg)_ |
| `onboarding.doneBody` | "Ask Apollo Anything" |
| `onboarding.stepIndicator` | _(template, 2 args)_ |
| `onboarding.sampleNote` | "Add a welcome note with example prompts" |
| `onboarding.signInBanner` | "Sign in to use Apollo’s assistant." |
| `onboarding.signInAction` | "Sign in" |
| `onboarding.byokKeysBanner` | "The assistant isn't set up yet. Everything local still works." |
| `onboarding.byokKeysAction` | "Set up" |
| `onboarding.dismiss` | "Dismiss" |
| `onboarding.welcomeNote` | "Things you can ask Apollo\n\n• \"Set a timer for 10 minutes\"\n• \"What's the weather this weekend?\"\n• \"Put dentist on my calendar Tuesday at 3\"\n• \"Remind me to call mom tomorrow at 6\"\n• \"Take a note: the wifi password is hunter2\"\n• \"What did I say about the drone idea?\"\n• Paste a link and ask \"what does this say?\"\n\nThis is a normal note. Edit it or delete it whenever you like." |
| `settings.appearance.label` | "Appearance" |
| `settings.appearance.light` | "Light" |
| `settings.appearance.dark` | "Dark" |
| `settings.appearance.system` | "Auto" |
| `settings.text.font` | "Font" |
| `settings.text.size` | "Text size" |
| `settings.text.fonts.default` | "Default" |
| `settings.text.fonts.humanist` | "Humanist" |
| `settings.text.fonts.serif` | "Serif" |
| `settings.text.fonts.mono` | "Mono" |
| `settings.text.sizes.small` | "Small" |
| `settings.text.sizes.default` | "Default" |
| `settings.text.sizes.large` | "Large" |
| `settings.text.sizes.larger` | "Larger" |
| `settings.customShortcut` | "Custom…" |
| `settings.pressShortcut` | "Press your shortcut" |
| `settings.tabs.general` | "General" |
| `settings.tabs.account` | "Account" |
| `settings.tabs.capabilities` | "Capabilities" |
| `settings.tabs.timeFocus` | "Time and Focus" |
| `settings.tabs.customize` | "Customize" |
| `settings.tabs.privacy` | "Privacy" |
| `settings.tabs.about` | "About" |
| `settings.tabs.keys` | "Keys" |
| `settings.search.placeholder` | "Search settings" |
| `settings.search.noResults` | _(template, 1 arg)_ |
| `settings.search.resultsLabel` | "Search results" |
| `settings.timeFocus.title` | "Time and Focus" |
| `settings.timeFocus.subtitle` | "When Apollo may interrupt you, and when it should stay quiet." |
| `settings.timeFocus.quietHours` | "Quiet Hours" |
| `settings.timeFocus.quietHoursBody` | "Nudges stay silent and alerts do not speak during this window. Timers and alarms still ring." |
| `settings.timeFocus.quietFrom` | "From" |
| `settings.timeFocus.quietTo` | "To" |
| `settings.timeFocus.breaks` | "Break Reminders" |
| `settings.timeFocus.breaksBody` | "A quiet nudge to step away. Off by default, skipped during quiet hours, and never mid-conversation." |
| `settings.timeFocus.breakEvery` | "Remind me every" |
| `settings.timeFocus.breakOnlyActive` | "Only while I am using the computer" |
| `settings.timeFocus.breakOnlyActiveHint` | "Skips the reminder if you have been away anyway." |
| `settings.timeFocus.minutes` | _(template, 1 arg)_ |
| `settings.timeFocus.seconds` | _(template, 1 arg)_ |
| `settings.timeFocus.dailyBrief` | "Daily Brief" |
| `settings.timeFocus.dailyBriefBody` | "The morning summary of your day." |
| `settings.timeFocus.briefTime` | "Deliver at" |
| `settings.timeFocus.followUp` | "Follow-up Window" |
| `settings.timeFocus.followUpFor` | "Keep listening for" |
| `settings.timeFocus.followUpBody` | "How long Apollo keeps listening after it answers, so you can reply without the wake word." |
| `settings.capabilities.title` | "Capabilities" |
| `settings.capabilities.subtitle` | "What Apollo is allowed to do, and how it talks." |
| `settings.capabilities.voiceSection` | "Voice" |
| `settings.capabilities.proactiveSection` | "Proactive Nudges" |
| `settings.capabilities.calendarSection` | "Calendars" |
| `settings.capabilities.filesSection` | "Files It May Read" |
| `settings.capabilities.filesBody` | "Apollo can only search and read inside these folders." |
| `settings.customize.title` | "Customize" |
| `settings.customize.subtitle` | "Connect other services and tailor what Apollo can reach." |
| `settings.customize.skills` | "Skills" |
| `settings.customize.skillsBody` | "Standing instructions Apollo follows in every conversation: how to talk, what language, what to always do. Apollo's safety rules still apply." |
| `settings.customize.skillsEmpty` | "No skills yet." |
| `settings.customize.skillAdd` | "Add a skill" |
| `settings.customize.skillName` | "Skill name" |
| `settings.customize.skillNamePlaceholder` | "Name (e.g. Terse mode)" |
| `settings.customize.skillPrompt` | "Instructions" |
| `settings.customize.skillPromptPlaceholder` | "What should Apollo always do?" |
| `settings.customize.skillSave` | "Save" |
| `settings.customize.skillCancel` | "Cancel" |
| `settings.customize.skillDelete` | "Delete skill" |
| `settings.customize.connectors` | "Connectors" |
| `settings.customize.connectorsBody` | "Accounts Apollo can read from, with your permission." |
| `settings.customize.feeds` | "News sources" |
| `settings.customize.feedsBody` | "The feeds behind your daily brief and news card." |
| `settings.account.title` | "Your Apollo Account" |
| `settings.account.signedInAs` | _(template, 1 arg)_ |
| `settings.account.signIn` | "Sign in" |
| `settings.account.signInBody` | "Your settings come with you. Notes and calendar stay on this device." |
| `settings.account.signingIn` | "Signing in…" |
| `settings.account.emailLabel` | "Email *" |
| `settings.account.loginLabel` | "Email or username *" |
| `settings.account.usernameLabel` | "Username *" |
| `settings.account.passwordLabel` | "Password *" |
| `settings.account.nameLabel` | "Name *" |
| `settings.account.createAccount` | "Create account" |
| `settings.account.creatingAccount` | "Creating your account…" |
| `settings.account.welcomeBack` | "Welcome Back" |
| `settings.account.welcomeToApollo` | "Welcome to Apollo" |
| `settings.account.or` | "or" |
| `settings.account.continueWithGoogle` | "Continue with Google" |
| `settings.account.haveAccountText` | "Already have an account?" |
| `settings.account.signInLink` | "Sign in" |
| `settings.account.needAccountText` | "Don't have an account?" |
| `settings.account.signUpLink` | "Sign up" |
| `settings.account.forgotPassword` | "Forgot password?" |
| `settings.account.forgotTitle` | "Forgot Password" |
| `settings.account.resetTitle` | "Reset Password" |
| `settings.account.codeTitle` | "Check Your Email" |
| `settings.account.continueLabel` | "Continue" |
| `settings.account.checkingCode` | "Checking…" |
| `settings.account.newPasswordLabel` | "New password *" |
| `settings.account.confirmPasswordLabel` | "Confirm new password *" |
| `settings.account.sendCode` | "Send Code" |
| `settings.account.sendingCode` | "Sending…" |
| `settings.account.codeSent` | "If that email has an account, we sent a 6-digit code. It is valid for 15 minutes." |
| `settings.account.codeLabel` | "Code *" |
| `settings.account.codeDigit` | _(template, 1 arg)_ |
| `settings.account.resetPassword` | "Reset Password" |
| `settings.account.resettingPassword` | "Resetting…" |
| `settings.account.backToSignIn` | "Back to sign in" |
| `settings.account.resendCode` | "Send a new code" |
| `settings.account.showPassword` | "Show password" |
| `settings.account.hidePassword` | "Hide password" |
| `settings.account.passwordHint` | "At least 10 characters, with an uppercase letter and a special character." |
| `settings.account.errNameRequired` | "Enter your name." |
| `settings.account.errEmailInvalid` | "Enter a valid email address." |
| `settings.account.errLoginRequired` | "Enter your email or username." |
| `settings.account.errUsernameInvalid` | "Use 3 to 20 letters, numbers or underscores." |
| `settings.account.errUsernameTaken` | "That username is already in use." |
| `settings.account.errPasswordRequired` | "Enter your password." |
| `settings.account.errCodeInvalid` | "Enter the 6-digit code." |
| `settings.account.errCodeWrong` | "That code is wrong or has expired. Send a new one." |
| `settings.account.errPasswordWeak` | "Use at least 10 characters, with an uppercase letter and a special character." |
| `settings.account.errPasswordCommon` | "That password is too common." |
| `settings.account.errPasswordMismatch` | "The two passwords do not match." |
| `settings.account.errInvalidCredentials` | "That email or username and password do not match." |
| `settings.account.errEmailTaken` | "That email cannot be used. Try signing in instead." |
| `settings.account.errTooManyAttempts` | "Too many attempts. Try again in 15 minutes." |
| `settings.account.errNetwork` | "Could not reach Apollo. Check your connection and try again." |
| `settings.account.errBusy` | "Already signing in." |
| `settings.account.errGeneric` | "Sign-in failed. Try again." |
| `settings.account.signOut` | "Sign out" |
| `settings.account.usage` | _(template, 2 args)_ |
| `settings.account.usageResets` | _(template, 1 arg)_ |
| `settings.account.nearLimit` | "You're close to this period's limit." |
| `settings.account.overLimit` | "You've used this period's requests. Local features keep working." |
| `settings.account.byokNotice` | "This build runs entirely on your own machine. No account needed." |
| `settings.calendars.title` | "Calendars" |
| `settings.calendars.subtitle` | "Organize events into color-coded calendars." |
| `settings.calendars.addNew` | "Add calendar" |
| `settings.calendars.newColor` | "Color for the new calendar" |
| `settings.calendars.newNamePlaceholder` | "Calendar name" |
| `settings.calendars.makeDefault` | "Make default" |
| `settings.calendars.isDefault` | "Default" |
| `settings.calendars.rename` | "Rename" |
| `settings.calendars.delete` | "Delete" |
| `settings.calendars.googleBadge` | "Google" |
| `settings.calendars.readOnlyBadge` | "read-only" |
| `settings.calendars.linkBadge` | "Link" |
| `settings.calendars.linkTitle` | "Connect a Calendar" |
| `settings.calendars.linkInfo` | "Connect an Apple, Outlook, or any other calendar. In that calendar app, choose Share or Subscribe and copy the link it shows (it often ends in .ics), then paste it here. Apollo shows those events and checks again every few hours. It cannot change them." |
| `settings.calendars.linkPlaceholder` | "Calendar link" |
| `settings.calendars.linkAdd` | "Connect" |
| `settings.calendars.linkAdding` | "Connecting…" |
| `settings.calendars.linkRefresh` | "Check Links Again" |
| `settings.calendars.linkErrors.invalidUrl` | "That does not look like a calendar link." |
| `settings.calendars.linkErrors.unreachable` | "Apollo could not open that link." |
| `settings.calendars.linkErrors.notCalendar` | "That link is not a calendar." |
| `settings.calendars.linkErrors.tooLarge` | "That calendar is too large." |
| `settings.calendars.linkErrors.already` | "That calendar is already added." |
| `settings.calendars.deleteHasEvents` | _(template, 1 arg)_ |
| `settings.calendars.reassignConfirm` | "Move and delete" |
| `settings.calendars.cancel` | "Cancel" |
| `settings.calendars.cannotDeleteLast` | "You need at least one calendar." |
| `settings.calendars.genericError` | "That didn't work. Try again." |
| `settings.calendars.hasEvents` | "That calendar still has events. Move them to another calendar first." |
| `settings.calendars.cannotDeleteDefault` | "The default calendar cannot be deleted." |
| `settings.calendars.notFound` | "That calendar no longer exists." |
| `settings.calendars.invalidReassign` | "Pick a different calendar to move those events to." |
| `settings.proactive.title` | "Proactive Nudges" |
| `settings.proactive.what` | "Short reminders Apollo shows on its own, like a meeting about to start or a task that is overdue." |
| `settings.proactive.master` | "Let Apollo nudge me" |
| `settings.proactive.maxPerDay` | "Maximum nudges per day" |
| `settings.proactive.voiceOnNudges` | "Speak time-sensitive nudges" |
| `settings.proactive.leadMinutes` | "Remind me" |
| `settings.proactive.minutesBefore` | _(template, 1 arg)_ |
| `settings.proactive.digestTime` | "Time" |
| `settings.proactive.staleHours` | "Waiting longer than" |
| `settings.proactive.days` | _(template, 1 arg)_ |
| `settings.proactive.recent` | "Recent Nudges" |
| `settings.proactive.noRecent` | "No nudges yet." |
| `settings.proactive.outcomeLabels.acted` | "acted" |
| `settings.proactive.outcomeLabels.dismissed` | "dismissed" |
| `settings.proactive.outcomeLabels.snoozed` | "snoozed" |
| `settings.proactive.outcomeLabels.expired` | "expired" |
| `settings.general.launchAtLogin` | "Open at login" |
| `settings.general.launchAtLoginInfo` | "Apollo starts by itself when you log in to your computer, so Hey Apollo works right away." |
| `settings.general.advanced` | "Advanced" |
| `settings.general.openWorkspaceOnLaunch` | "Open Workspace on launch" |
| `settings.general.defaultView` | "Workspace opens to" |
| `settings.general.chatShowToolActivity` | "Show tool activity in chat" |
| `settings.general.chatAutoScroll` | "Chat follows new messages" |
| `settings.general.resetOrbPosition` | "Reset orb position" |
| `settings.general.quickCaptureHotkey` | "Quick Capture hotkey" |
| `settings.general.quickCaptureType` | "Quick Capture default" |
| `settings.profile.title` | "Your Profile" |
| `settings.profile.name` | "Name" |
| `settings.profile.nameRequired` | "Name *" |
| `settings.profile.location` | "Location" |
| `settings.profile.locationInfo` | "Used for the weather where you are, your time zone, and news from your country. You can leave it empty." |
| `settings.profile.useMyLocation` | "Use my location" |
| `settings.profile.locating` | "Finding your location…" |
| `settings.profile.locateFailed` | "Couldn't find your location. Choose a city instead." |
| `settings.profile.orChooseCity` | "Or choose a city" |
| `settings.profile.country` | "Country" |
| `settings.profile.countryPlaceholder` | "Select a country…" |
| `settings.profile.city` | "City" |
| `settings.profile.cityPlaceholder` | "Type your city…" |
| `settings.profile.cityPickCountryFirst` | "Choose a country first" |
| `settings.profile.cityNoMatches` | "No matching cities" |
| `settings.profile.units` | "Units" |
| `settings.profile.imperial` | "Fahrenheit" |
| `settings.profile.metric` | "Celsius" |
| `settings.profile.timeFormat` | "Time format" |
| `settings.profile.locationLookupFailed` | "Couldn't reach the location service. Check your connection and try again." |
| `settings.profile.h12` | "12-hour" |
| `settings.profile.h24` | "24-hour" |
| `settings.profile.weekStart` | "Week starts on" |
| `settings.profile.monday` | "Monday" |
| `settings.profile.sunday` | "Sunday" |
| `settings.profile.clearHome` | "Clear" |
| `settings.about.title` | "About Apollo" |
| `settings.about.version` | _(template, 1 arg)_ |
| `settings.about.checkUpdates` | "Check for updates" |
| `settings.about.checking` | "Checking…" |
| `settings.about.upToDate` | "You're up to date." |
| `settings.about.updateAvailable` | _(template, 1 arg)_ |
| `settings.about.updatesDisabled` | "Updates apply to installed builds only." |
| `settings.about.licenses` | "Open-source licenses" |
| `settings.about.openLogs` | "Open logs folder" |
| `settings.about.advanced` | "Advanced & diagnostics" |
| `settings.voice.wakeInfo` | "Say \"Hey Apollo\" to start talking, without touching the keyboard." |
| `settings.voice.sensitivityInfo` | "How easily Apollo hears its name. Higher catches more, but can wake it by mistake." |
| `settings.voice.pttInfo` | "Press a keyboard shortcut and speak, without saying \"Hey Apollo\" first." |
| `settings.voice.wake` | "Wake word" |
| `settings.voice.sensitivity` | "Sensitivity" |
| `settings.voice.ptt` | "Push to talk" |
| `settings.voice.pttHotkey` | "Push-to-talk hotkey" |
| `settings.voice.voice` | "Voice" |
| `settings.voice.preview` | "Preview" |
| `settings.voice.dnd` | "Do not disturb" |
| `settings.voice.inputDevice` | "Microphone" |
| `settings.voice.outputDevice` | "Speaker" |
| `settings.voice.systemDefault` | "System default" |
| `settings.voice.ttsRate` | "Speech rate" |
| `settings.voice.screenSide` | "Voice screen side" |
| `settings.voice.left` | "Left" |
| `settings.voice.right` | "Right" |
| `settings.voice.earconVolume` | "Sound volume" |
| `settings.voice.followup` | "Follow-up window" |
| `settings.voice.off` | "Off" |
| `settings.voice.pauseWakeOnBattery` | "Pause wake word on battery" |
| `settings.accounts.gmail` | "Gmail" |
| `settings.accounts.connect` | "Connect" |
| `settings.accounts.disconnect` | "Disconnect" |
| `settings.accounts.reconnect` | "Reconnect" |
| `settings.accounts.reauthBadge` | "Reconnect needed" |
| `settings.accounts.connectedAs` | _(template, 1 arg)_ |
| `settings.accounts.notConnected` | "Not connected" |
| `settings.keys.title` | "API Keys" |
| `settings.keys.test` | "Test" |
| `settings.keys.ok` | "Key works." |
| `settings.keys.bad` | _(template, 1 arg)_ |
| `settings.keys.providers.anthropic` | "Anthropic" |
| `settings.keys.providers.deepgram` | "Deepgram" |
| `settings.keys.providers.brave` | "Brave Search" |
| `settings.keys.providers.picovoice` | "Picovoice" |
| `settings.keys.configured` | _(template, 2 args)_ |
| `settings.keys.remove` | "Remove" |
| `settings.keys.replace` | "Replace" |
| `settings.keys.pastePlaceholder` | "Paste key (write-only)" |
| `settings.privacy.intro` | "What Apollo keeps on this device, and how to remove it." |
| `settings.privacy.noFacts` | "Nothing remembered yet." |
| `settings.privacy.weeklyBackup` | "Weekly auto-backup" |
| `settings.privacy.history` | "Keep Conversation History" |
| `settings.privacy.historyHint` | "Lets Apollo remember your past chats so it can find them for you later. Turning this off also removes them from what Apollo can search." |
| `settings.privacy.memoryFacts` | "Remembered Facts" |
| `settings.privacy.egress` | "Apollo Only Talks to These Hosts" |
| `settings.privacy.approvedDirs` | "Folders Apollo May Search" |
| `settings.privacy.addFolder` | "Add folder…" |
| `settings.privacy.wipe` | "Wipe all data" |
| `settings.privacy.wipeConfirmPrompt` | "Type ERASE to delete everything." |
| `settings.privacy.wipeConfirmWord` | "ERASE" |
| `settings.privacy.memoryIndex` | "Memory Index" |
| `settings.privacy.memoryIndexWhat` | "Lets Apollo find things in your notes, past chats and remembered facts, even when you do not remember the exact words. This happens on this device and nothing is uploaded." |
| `settings.privacy.memoryIndexCounts` | _(template, 4 args)_ |
| `settings.privacy.memoryIndexDisabled` | "Search is off. Rebuild to turn it back on." |
| `settings.privacy.memoryIndexPending` | _(template, 1 arg)_ |
| `settings.privacy.rebuildIndex` | "Rebuild index" |
| `settings.privacy.clearIndex` | "Clear index" |
| `settings.privacy.embedderState` | _(template, 1 arg)_ |
| `settings.privacy.data` | "Your Data" |
| `settings.privacy.backupNow` | "Back up now" |
| `settings.privacy.backupDone` | "Backed up" |
| `settings.privacy.backupReason.pre-migrate` | "Before an update" |
| `settings.privacy.backupReason.auto` | "Weekly" |
| `settings.privacy.backupReason.manual` | "Saved" |
| `settings.privacy.backups` | "Backups" |
| `settings.privacy.restore` | "Restore" |
| `settings.privacy.restoreConfirm` | _(template, 1 arg)_ |
| `settings.privacy.export` | "Export…" |
| `settings.privacy.exportWithChats` | "Include conversations in export" |
| `settings.privacy.import` | "Import…" |
| `settings.privacy.exportDone` | _(template, 1 arg)_ |
| `settings.privacy.importDone` | _(template, 1 arg)_ |
| `settings.privacy.actionLog` | "Action Log" |
| `settings.privacy.actionLogEmpty` | "Nothing yet." |
| `settings.privacy.actionOutcome.executed` | "Done" |
| `settings.privacy.actionOutcome.denied` | "Not done" |
| `settings.privacy.actionOutcome.canceled` | "Canceled" |
| `settings.privacy.actionOutcome.expired` | "Expired" |
| `settings.privacy.actionOutcome.undone` | "Undone" |
| `settings.diagnostics.perf` | "Latency (ms)" |
| `settings.diagnostics.adapters` | "Adapters" |
| `settings.diagnostics.logs` | "Recent log" |
| `settings.diagnostics.copy` | "Copy diagnostics" |
| `settings.diagnostics.resources` | "Resources (RSS)" |
| `notifications.breakTitle` | "Time for a break" |
| `notifications.breakBody` | "You've been at it a while. Stretch, look away, get some water." |
| `notifications.whileAwayTitle` | "While you were away" |
| `notifications.voiceDisabled` | "Voice is disabled after repeated audio errors. Text still works." |
| `notifications.updateReady` | "An update is ready. It will apply on next launch." |
| `fastPath.unsupportedAlternative` | _(template, 1 arg)_ |
| `nudges.firstNudgeExplainer` | "I'll occasionally surface things like this. You can tune or turn these off in Settings > Capabilities." |
| `nudges.dismiss` | "Dismiss" |
| `nudges.snooze5` | "Snooze 5 min" |
| `nudges.openCalendar` | "Open calendar" |
| `nudges.openToday` | "Open today" |
| `nudges.openInbox` | "Open inbox" |
| `nudges.meetingLeadTitle` | _(template, 2 args)_ |
| `nudges.meetingLeadBody` | _(template, 2 args)_ |
| `nudges.tomorrowPreviewTitle` | _(template, 1 arg)_ |
| `nudges.tomorrowPreviewBody` | "Here is how tomorrow looks." |
| `nudges.overdueTodosTitle` | _(template, 1 arg)_ |
| `nudges.overdueTodosBody` | _(template, 1 arg)_ |
| `nudges.needsReplyTitle` | _(template, 1 arg)_ |
| `nudges.needsReplyBody` | _(template, 1 arg)_ |
| `nudges.weatherHeadsUpTitle` | "Rain likely" |
| `nudges.weatherHeadsUpBody` | _(template, 1 arg)_ |
| `nudges.ruleNames.meeting_lead` | "meeting reminders" |
| `nudges.ruleNames.tomorrow_preview` | "tomorrow's preview" |
| `nudges.ruleNames.overdue_todos` | "overdue to-do nudges" |
| `nudges.ruleNames.needs_reply` | "reply reminders" |
| `nudges.ruleNames.weather_heads_up` | "weather heads-ups" |
| `nudges.ruleTitles.meeting_lead` | "Meeting Reminders" |
| `nudges.ruleTitles.tomorrow_preview` | "Tomorrow's Preview" |
| `nudges.ruleTitles.overdue_todos` | "Overdue Tasks" |
| `nudges.ruleTitles.needs_reply` | "Reply Reminders" |
| `nudges.ruleTitles.weather_heads_up` | "Weather Alerts" |
| `nudges.ruleDescriptions.meeting_lead` | "A quiet heads-up a few minutes before a meeting starts." |
| `nudges.ruleDescriptions.tomorrow_preview` | "An evening summary when tomorrow is busy or starts early." |
| `nudges.ruleDescriptions.overdue_todos` | "A once-a-day nudge when to-dos are more than a day overdue." |
| `nudges.ruleDescriptions.needs_reply` | "A daily digest of inbound email threads waiting on your reply." |
| `nudges.ruleDescriptions.weather_heads_up` | "A morning heads-up when rain is likely before an event with a location." |
| `nudges.autoTuneQuestion` | _(template, 1 arg)_ |
| `nudges.autoTuneYes` | "Yes, stop" |
| `nudges.autoTuneKeep` | "Keep" |
| `nudges.stopped` | _(template, 1 arg)_ |
| `nudges.ruleDisabled` | _(template, 1 arg)_ |
| `nudges.ruleEnabled` | _(template, 1 arg)_ |
| `nudges.allDisabled` | "I've turned off all proactive nudges." |
| `nudges.allEnabled` | "I've turned all proactive nudges back on." |
| `nudges.status` | _(template, 2 args)_ |
| `nudges.quietHeading` | "How Quiet Works" |
| `nudges.quietExplanation` | "Apollo stays quiet during your Do Not Disturb hours and fullscreen apps, caps nudges per day, and spaces them at least 20 minutes apart." |
| `nudges.recentNudges` | "Recent Nudges" |
| `quickCapture.placeholder` | "Capture a thought…" |
| `quickCapture.chipNote` | "Note" |
| `quickCapture.chipTodo` | "To-do" |
| `quickCapture.chipReminder` | _(template, 1 arg)_ |
| `quickCapture.savedNote` | "note" |
| `quickCapture.savedTodo` | "to-do" |
| `quickCapture.savedReminder` | "reminder" |
| `recall.title` | "From Your Notes & Memory" |
| `recall.empty` | "No matches in your notes, chats, or memory." |
| `a11y.voiceState.idle` | "" |
| `a11y.voiceState.waking` | "Waking" |
| `a11y.voiceState.listening` | "Listening" |
| `a11y.voiceState.thinking` | "Thinking" |
| `a11y.voiceState.speaking` | "Speaking" |
| `a11y.voiceState.followup` | "Listening for a follow-up" |
| `a11y.voiceState.muted` | "Muted" |
| `a11y.voiceState.error` | "Voice error" |
| `a11y.nudge` | "You have a nudge" |
| `a11y.copy` | "Copy" |
| `a11y.color` | "Color" |
| `alerts.timer` | "Timer" |
| `alerts.alarm` | "Alarm" |
| `alerts.reminder` | "Reminder" |
| `alerts.dismiss` | "Dismiss" |
| `alerts.complete` | "Done" |
| `alerts.remindLater` | "Not now" |
| `alerts.snoozeMin` | _(template, 1 arg)_ |
| `alerts.since` | _(template, 1 arg)_ |
| `alerts.now` | "now" |
| `alerts.dndSilent` | "Silenced (Do Not Disturb)." |
| `alerts.ariaRinging` | _(template, 1 arg)_ |
| `usage.warnCard` | "Heads up: today's usage passed your limit." |
| `usage.panelTitle` | "Usage" |
| `usage.today` | "Today" |
| `usage.month` | "This month" |
| `permissions.accessibilityHint` | "I need Accessibility permission to see the active window. Grant it in System Settings > Privacy & Security > Accessibility, then enable Apollo." |
| `permissions.micHint` | "I need microphone permission to hear you. Grant it in System Settings > Privacy & Security > Microphone." |
| `workspace.nav.appName` | "Apollo" |
| `workspace.nav.chat` | "Chat" |
| `workspace.nav.today` | "Home" |
| `workspace.nav.calendar` | "Calendar" |
| `workspace.nav.notes` | "Notes" |
| `workspace.nav.todo` | "To Do" |
| `workspace.nav.settings` | "Settings" |
| `workspace.nav.collapse` | "Hide Sidebar" |
| `workspace.nav.expand` | "Show Sidebar" |
| `workspace.accountMenu.trigger` | "Account and settings" |
| `workspace.accountMenu.settings` | "Settings" |
| `workspace.accountMenu.settingsShortcut` | "⌘," |
| `workspace.accountMenu.help` | "Get help" |
| `workspace.accountMenu.signOut` | "Log out" |
| `workspace.accountMenu.signIn` | "Sign in" |
| `workspace.accountMenu.signedOut` | "Not signed in" |
| `workspace.accountMenu.signInPrompt` | "Sign in to use the assistant" |
| `workspace.accountMenu.syncPrompt` | "Sign in to sync" |
| `workspace.accountMenu.localProfile` | "This device" |
| `workspace.accountMenu.byokSubtitle` | "On this device" |
| `workspace.undo.undid` | _(template, 1 arg)_ |
| `workspace.undo.nothing` | "Nothing to undo" |
| `workspace.chats.filter` | "Search chats…" |
| `workspace.chats.empty` | "No conversations yet." |
| `workspace.chats.delete` | "Delete" |
| `workspace.chats.deleteConfirm` | "Delete this conversation and its messages?" |
| `workspace.chat.modelPicker` | "Model" |
| `workspace.chat.composerPlaceholder` | "Ask Apollo…" |
| `workspace.chat.tapToSpeak` | "Tap to speak" |
| `workspace.chat.quick.add` | "Add a quick question" |
| `workspace.chat.quick.edit` | "Edit quick questions" |
| `workspace.chat.quick.done` | "Done editing" |
| `workspace.chat.quick.nickname` | "Nickname *" |
| `workspace.chat.quick.question` | "Question *" |
| `workspace.chat.quick.errNickname` | "Give it a nickname." |
| `workspace.chat.quick.errQuestion` | "Write the question." |
| `workspace.chat.quick.save` | "Save" |
| `workspace.chat.quick.cancel` | "Cancel" |
| `workspace.chat.quick.remove` | "Delete" |
| `workspace.chat.send` | "Send" |
| `workspace.chat.stop` | "Stop" |
| `workspace.chat.sendHintEnter` | "Enter to send · Shift+Enter for a new line" |
| `workspace.chat.newChat` | "New chat" |
| `workspace.chat.emptyGreeting` | _(template, 1 arg)_ |
| `workspace.chat.jumpToLatest` | "Jump to latest" |
| `workspace.chat.showEarlier` | _(template, 1 arg)_ |
| `workspace.chat.usedTools` | _(template, 1 arg)_ |
| `workspace.chat.thinking` | "Thinking…" |
| `workspace.chat.copy` | "Copy" |
| `workspace.chat.copied` | "Copied" |
| `workspace.chat.regenerate` | "Regenerate" |
| `workspace.chat.edit` | "Edit" |
| `workspace.chat.editDiscardNote` | "Editing resends from here and discards later replies." |
| `workspace.chat.editSave` | "Send" |
| `workspace.chat.editCancel` | "Cancel" |
| `workspace.chat.speakThis` | "Speak this" |
| `workspace.chat.dictate` | "Dictate into the composer" |
| `workspace.chat.dictateUnavailable` | "Dictation is unavailable right now" |
| `workspace.chat.dictating` | "Listening… tap to stop" |
| `workspace.chat.degradedBanner` | _(template, 1 arg)_ |
| `workspace.chat.degradedLlm` | "The assistant" |
| `workspace.chat.historyDisabled` | "Conversation history is off, so chats are not saved. You can still chat; turn history on in Settings → Privacy." |
| `workspace.chat.historyDisabledLink` | "Open Privacy settings" |
| `workspace.chat.rename` | "Rename" |
| `workspace.chat.renamePrompt` | "Conversation name" |
| `workspace.chat.pin` | "Pin" |
| `workspace.chat.unpin` | "Unpin" |
| `workspace.chat.rowMenu` | "Conversation actions" |
| `workspace.chat.collapseSidebar` | "Hide the conversation list" |
| `workspace.chat.expandSidebar` | "Show the conversation list" |
| `workspace.chat.groupPinned` | "Pinned" |
| `workspace.chat.groupToday` | "Today" |
| `workspace.chat.groupYesterday` | "Yesterday" |
| `workspace.chat.groupWeek` | "Previous 7 days" |
| `workspace.chat.groupOlder` | "Older" |
| `workspace.chat.messageCount` | _(template, 1 arg)_ |
| `workspace.greeting` | _(template, 2 args)_ |
| `workspace.today.refresh` | "Refresh" |
| `workspace.today.emptyEvents` | "Nothing scheduled today." |
| `workspace.today.emptyWeather` | "Add your location to see the weather." |
| `workspace.today.setLocation` | "Set your location" |
| `workspace.today.emptyNews` | "No headlines right now." |
| `workspace.today.loadFailed` | "Couldn't load this. Press Refresh to try again." |
| `workspace.today.newEvent` | "New event" |
| `workspace.today.edit` | "Edit" |
| `workspace.today.editTitle` | "Home Widgets" |
| `workspace.today.editDone` | "Done" |
| `workspace.today.dragToMove` | "Drag to move" |
| `workspace.today.showWidget` | _(template, 1 arg)_ |
| `workspace.today.widgets.schedule` | "Today's Schedule" |
| `workspace.today.widgets.todo` | "To Do" |
| `workspace.today.widgets.weather` | "Weather" |
| `workspace.today.widgets.news` | "Today's News" |
| `workspace.today.widgets.notes` | "Pinned Notes" |
| `workspace.today.emptyTodo` | "Nothing due or urgent." |
| `workspace.today.emptyNotes` | "Pin a note to keep it here." |
| `workspace.today.nothingShown` | "Home is empty. Press Edit to pick what to show." |
| `workspace.calendar.month` | "Month" |
| `workspace.calendar.week` | "Week" |
| `workspace.calendar.agenda` | "Agenda" |
| `workspace.calendar.today` | "Today" |
| `workspace.calendar.prev` | "Previous" |
| `workspace.calendar.next` | "Next" |
| `workspace.calendar.prevYear` | "Previous year" |
| `workspace.calendar.nextYear` | "Next year" |
| `workspace.calendar.jumpTo` | "Jump to a month and year" |
| `workspace.calendar.jump` | "Go" |
| `workspace.calendar.year` | "Year" |
| `workspace.calendar.moreEvents` | _(template, 1 arg)_ |
| `workspace.calendar.newEvent` | "New event" |
| `workspace.calendar.allDay` | "All day" |
| `workspace.calendar.tzDiffers` | _(template, 1 arg)_ |
| `workspace.scopeDialog.title` | "This is a repeating event" |
| `workspace.scopeDialog.body` | "Apply your change to just this one, or all of them?" |
| `workspace.scopeDialog.single` | "This event" |
| `workspace.scopeDialog.all` | "All events" |
| `workspace.scopeDialog.cancel` | "Cancel" |
| `workspace.editor.title` | "Event" |
| `workspace.editor.titleField` | "Title" |
| `workspace.editor.allDay` | "All day" |
| `workspace.editor.start` | "Start" |
| `workspace.editor.end` | "End" |
| `workspace.editor.calendar` | "Calendar" |
| `workspace.editor.colorLabel` | "Color" |
| `workspace.editor.newCalendar` | "New calendar" |
| `workspace.editor.calendarName` | "Calendar name" |
| `workspace.editor.addCalendar` | "Add" |
| `workspace.editor.readOnly` | "read-only" |
| `workspace.editor.timezone` | "Time zone" |
| `workspace.editor.recurrence` | "Repeat" |
| `workspace.editor.recNone` | "None" |
| `workspace.editor.recDaily` | "Daily" |
| `workspace.editor.recWeekly` | _(template, 1 arg)_ |
| `workspace.editor.recWeekdays` | "Weekdays" |
| `workspace.editor.recMonthly` | _(template, 1 arg)_ |
| `workspace.editor.recCustom` | "Custom days" |
| `workspace.editor.weekdayNames.SU` | "Sunday" |
| `workspace.editor.weekdayNames.MO` | "Monday" |
| `workspace.editor.weekdayNames.TU` | "Tuesday" |
| `workspace.editor.weekdayNames.WE` | "Wednesday" |
| `workspace.editor.weekdayNames.TH` | "Thursday" |
| `workspace.editor.weekdayNames.FR` | "Friday" |
| `workspace.editor.weekdayNames.SA` | "Saturday" |
| `workspace.editor.location` | "Location" |
| `workspace.editor.notes` | "Notes" |
| `workspace.editor.reminder` | "Reminder" |
| `workspace.editor.reminderChoice` | _(template, 1 arg)_ |
| `workspace.editor.save` | "Save" |
| `workspace.editor.delete` | "Delete" |
| `workspace.editor.cancel` | "Cancel" |
| `workspace.editor.invalidRrule` | "Pick at least one day." |
| `workspace.editor.invalidTime` | "Please enter a valid start and end time." |
| `workspace.editor.pickDate` | "Pick a date" |
| `workspace.editor.pickTime` | "Pick a time" |
| `workspace.editor.prevMonth` | "Previous month" |
| `workspace.editor.nextMonth` | "Next month" |
| `workspace.editor.eventLength` | _(template, 1 arg)_ |
| `workspace.editor.saveFailed` | "Couldn't save the event." |
| `workspace.editor.readOnlyCalendar` | "That calendar is read-only, so its events cannot be added, changed, or moved here." |
| `workspace.notes.editorPlaceholder` | "Start writing, or press / for blocks…" |
| `workspace.notes.blockMenu` | "Insert a block" |
| `workspace.notes.blockMenuEmpty` | "No matching block" |
| `workspace.notes.searchPlaceholder` | "Search notes…" |
| `workspace.notes.todoSearchPlaceholder` | "Search to-dos…" |
| `workspace.notes.add` | "Add" |
| `workspace.notes.newNote` | "New Note" |
| `workspace.notes.newNoteIn` | _(template, 1 arg)_ |
| `workspace.notes.newTodoIn` | _(template, 1 arg)_ |
| `workspace.notes.folderSuggestions` | "Suggestions" |
| `workspace.notes.todoPresets[0]` | "Personal" |
| `workspace.notes.todoPresets[1]` | "Work" |
| `workspace.notes.todoPresets[2]` | "Shopping" |
| `workspace.notes.todoPresets[3]` | "Home" |
| `workspace.notes.todoPresets[4]` | "School" |
| `workspace.notes.todoPresets[5]` | "Health" |
| `workspace.notes.todoPresets[6]` | "Finance" |
| `workspace.notes.todoPresets[7]` | "Travel" |
| `workspace.notes.todoCreateFailed` | "Couldn't do that. Restart Apollo and try again." |
| `workspace.notes.todoNoFolders` | "No To Dos yet." |
| `workspace.notes.todoFolderName` | "Folder name" |
| `workspace.notes.todoListName` | "List name" |
| `workspace.notes.todoNewList` | "New To Do" |
| `workspace.notes.todoNoLists` | "No To Dos in this folder yet." |
| `workspace.notes.todoListCount` | _(template, 1 arg)_ |
| `workspace.notes.todoAdd` | "Add a to-do" |
| `workspace.notes.todoEmpty` | "Nothing here yet." |
| `workspace.notes.todoRemove` | "Remove" |
| `workspace.notes.todoRemovedOne` | "To-do deleted." |
| `workspace.notes.todoRemovedMany` | _(template, 1 arg)_ |
| `workspace.notes.todoListDeleted` | "To Do deleted." |
| `workspace.notes.todoListsDeleted` | _(template, 1 arg)_ |
| `workspace.notes.todoDetails` | "Edit" |
| `workspace.notes.todoText` | "Text" |
| `workspace.notes.todoPriority` | "Priority" |
| `workspace.notes.todoPriorityOf` | _(template, 1 arg)_ |
| `workspace.notes.todoPriorityInfo` | "1 is the most urgent, 5 the least." |
| `workspace.notes.todoClearDate` | "Clear date" |
| `workspace.notes.todoDue` | "Due" |
| `workspace.notes.todoNoDate` | "Not set" |
| `workspace.notes.todoDueOn` | _(template, 1 arg)_ |
| `workspace.notes.todoStartsOn` | _(template, 1 arg)_ |
| `workspace.notes.todoRange` | _(template, 2 args)_ |
| `workspace.notes.todoOverdue` | "Overdue" |
| `workspace.notes.todoBadDates` | "The start has to be on or before the due date." |
| `workspace.notes.todoSort` | "Sort" |
| `workspace.notes.todoSortOldest` | "Oldest first" |
| `workspace.notes.todoSortNewest` | "Newest first" |
| `workspace.notes.todoSortPriority` | "Priority" |
| `workspace.notes.todoSortDue` | "Due date" |
| `workspace.notes.todoProgress` | _(template, 2 args)_ |
| `workspace.notes.newFolder` | "New Folder" |
| `workspace.notes.folderName` | "Folder name" |
| `workspace.notes.folders` | "Folders" |
| `workspace.notes.noFolder` | "Main" |
| `workspace.notes.select` | "Select" |
| `workspace.notes.selectDone` | "Done" |
| `workspace.notes.selectedCount` | _(template, 1 arg)_ |
| `workspace.notes.deletedMany` | _(template, 1 arg)_ |
| `workspace.notes.moveToFolder` | "Folder" |
| `workspace.notes.folderNoteCount` | _(template, 1 arg)_ |
| `workspace.notes.folderEmpty` | "No notes in this folder yet." |
| `workspace.notes.folderAdd` | "Add" |
| `workspace.notes.pinned` | "Pinned" |
| `workspace.notes.titlePlaceholder` | "Untitled" |
| `workspace.notes.titleLabel` | "Note title" |
| `workspace.notes.formatting` | "Formatting" |
| `workspace.notes.untitled` | "Untitled" |
| `workspace.notes.saving` | "Saving…" |
| `workspace.notes.saved` | "Saved" |
| `workspace.notes.words` | _(template, 1 arg)_ |
| `workspace.notes.pin` | "Pin" |
| `workspace.notes.unpin` | "Unpin" |
| `workspace.notes.delete` | "Delete" |
| `workspace.notes.deletedToast` | "Note deleted." |
| `workspace.notes.trash` | "Trash" |
| `workspace.notes.trashInfo` | _(template, 1 arg)_ |
| `workspace.notes.todoTrashInfo` | _(template, 1 arg)_ |
| `workspace.notes.trashEmpty` | "The trash is empty." |
| `workspace.notes.trashBack` | "Back" |
| `workspace.notes.restore` | "Restore" |
| `workspace.notes.deleteForever` | "Delete Forever" |
| `workspace.notes.deleteForeverTitle` | "Delete This Note Forever?" |
| `workspace.notes.todoDeleteForeverTitle` | "Delete This To Do Forever?" |
| `workspace.notes.deleteForeverBody` | "It cannot be restored." |
| `workspace.notes.emptyTrash` | "Empty Trash" |
| `workspace.notes.emptyTrashTitle` | "Empty the Trash?" |
| `workspace.notes.todoEmptyTrashBody` | _(template, 1 arg)_ |
| `workspace.notes.emptyTrashBody` | _(template, 1 arg)_ |
| `workspace.notes.cancel` | "Cancel" |
| `workspace.notes.daysLeft` | _(template, 1 arg)_ |
| `workspace.notes.undo` | "Undo" |
| `workspace.notes.empty` | "No notes yet." |
| `workspace.notes.emptyEditor` | "No note selected." |
| `workspace.notes.placeholder` | "Start writing…" |
| `workspace.notes.previewFailed` | "Couldn't load a preview for that link." |
| `workspace.omni.placeholder` | "Search notes, to-dos, events, and memory…" |
| `workspace.omni.notes` | "Notes & To Do" |
| `workspace.omni.todoTag` | "To Do" |
| `workspace.omni.events` | "Events" |
| `workspace.omni.facts` | "Facts" |
| `workspace.omni.empty` | "No matches." |
| `workspace.stage.morningBrief` | "Morning Brief" |
| `workspace.stage.weatherIn` | _(template, 1 arg)_ |
| `workspace.stage.news` | "Latest News" |
| `workspace.stage.schedule` | "Your Schedule" |
| `workspace.stage.openInApollo` | "Open in Apollo" |
| `workspace.stage.copy` | "Copy" |
| `workspace.appOpened` | _(template, 1 arg)_ |
