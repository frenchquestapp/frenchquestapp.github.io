let questions = [];

const missionConfigs = {
  coffee_shop: {
    id: "coffee_shop",
    title: "Coffee Shop",
    dataPath: "./data/coffee_shop.json",
    sequenceLabel: "Mission 1",
    scenarioZh: "咖啡店",
    nextMissionId: "grocery_store",
    nextMissionLabel: "Grocery Store 已上線，可以繼續挑戰。",
    retakeRandomization: "global"
  },
  grocery_store: {
    id: "grocery_store",
    title: "Grocery Store",
    dataPath: "./data/grocery_store.json",
    sequenceLabel: "Mission 2",
    scenarioZh: "超市",
    nextMissionId: "banking",
    nextMissionLabel: "更多情境任務即將推出。",
    retakeRandomization: "section"
  },
  banking: {
    id: "banking",
    title: "Banking",
    dataPath: "./data/banking.json",
    sequenceLabel: "Mission 3",
    scenarioZh: "銀行",
    nextMissionId: "renting_apartment",
    nextMissionLabel: "Renting an Apartment 已上線，可以繼續挑戰。",
    retakeRandomization: "global"
  },
  renting_apartment: {
    id: "renting_apartment",
    title: "Renting an Apartment",
    dataPath: "./data/renting_apartment.json",
    sequenceLabel: "Mission 4",
    scenarioZh: "租屋",
    nextMissionId: null,
    nextMissionLabel: "更多情境任務即將推出。",
    retakeRandomization: "section"
  },
  christmas_challenge: {
    id: "christmas_challenge",
    title: "Christmas in Canada｜加拿大聖誕生活 🎄",
    dataPath: "./data/christmas_challenge.json",
    sequenceLabel: "Christmas Special",
    scenarioZh: "聖誕生活",
    nextMissionId: null,
    nextMissionLabel: "更多情境任務即將推出。",
    retakeRandomization: "section",
    seasonal: true,
    completionCopy: {
      eyebrow: "Christmas Challenge 完成",
      title: "Joyeux Noël !",
      intro: "恭喜你完成聖誕挑戰！<br>今天又多學會了一點法文。",
      nextStep: "祝你佳節愉快。完成待加強題目的複習，讓這些實用法文陪你度過加拿大的冬日。"
    },
    showLegacyCompletionCtas: false,
    miniReview: {
      defaultQuestionId: "CH001",
      bonusDataPath: "./data/christmas_bonus_questions.json",
      bonusByCategory: {
        "CH-R1": "CHB001",
        "CH-R2": "CHB002",
        "CH-R3": "CHB003"
      },
      categories: [
        { id: "CH-R1", name: "購物與價格", focus: "Prices, quantities and shopping information", questionIds: ["CH001", "CH002"], bonusId: "CHB001" },
        { id: "CH-R2", name: "日期與時間", focus: "Dates, times and event information", questionIds: ["CH003", "CH004", "CH005", "CH006"], bonusId: "CHB002" },
        { id: "CH-R3", name: "規則與生活資訊", focus: "Rules, conditions and practical arrangements", questionIds: ["CH007", "CH008", "CH009", "CH010"], bonusId: "CHB003" }
      ]
    }
  }
};

const runtimeParams = new URLSearchParams(window.location.search);
const runtimeConfig = window.frenchQuestRuntime || {};
const runtimeEnvironment = runtimeConfig.environment || runtimeParams.get("environment") || runtimeParams.get("env") || "production";
const isReviewEnvironment = Boolean(runtimeConfig.reviewMode) || ["staging", "review", "integrated-staging"].includes(runtimeEnvironment);
const publicMissionIds = Array.isArray(runtimeConfig.publicMissions)
  ? runtimeConfig.publicMissions
  : (isReviewEnvironment ? ["coffee_shop", "grocery_store", "banking"] : ["coffee_shop"]);
const earlyAccessMissionIds = Array.isArray(runtimeConfig.earlyAccessMissionIds)
  ? runtimeConfig.earlyAccessMissionIds
  : (isReviewEnvironment ? ["banking"] : []);
const directlyAccessibleMissionIds = [...new Set([...publicMissionIds, ...earlyAccessMissionIds])];
const requestedMissionId = runtimeParams.get("mission");
const shouldAutoStartMission = runtimeParams.get("start") === "1";
const shouldRetakeMission = runtimeParams.get("retake") === "1";
const shouldOpenChristmasBonusReview = runtimeParams.get("bonus_review") === "1";
const earlyAccessEligibilityStorageKey = "frenchQuestEarlyAccessMissionIdsV1";
const requestedMissionIsEarlyAccess = earlyAccessMissionIds.includes(requestedMissionId);
if (requestedMissionIsEarlyAccess && shouldAutoStartMission) rememberEarlyAccessMission(requestedMissionId);
const rememberedEarlyAccessMissionIds = getRememberedEarlyAccessMissionIds();
const requestedMissionIsAccessible = missionConfigs[requestedMissionId] && directlyAccessibleMissionIds.includes(requestedMissionId);
const missionId = requestedMissionIsAccessible ? requestedMissionId : "coffee_shop";
const missionConfig = missionConfigs[missionId];
if (missionConfig.seasonal) document.body.classList.add("christmas-experience");
const progressStoragePrefix = runtimeConfig.progressStoragePrefix || "";
const baseStorageKey = missionId === "coffee_shop"
  ? "frenchQuestProgressV03"
  : `frenchQuestProgressV03_${missionId}`;
const storageKey = `${progressStoragePrefix}${baseStorageKey}`;
maybeMigrateEarlyAccessGroceryProgress();
maybeMigrateEarlyAccessRentingProgress();
const visitorIdStorageKey = "frenchQuestVisitorIdV1";
const savedVocabularyStorageKey = "frenchQuestSavedVocabularyV1";
const xpPerCorrect = 10;
const waitlistUrl = "https://forms.gle/cgmTvvnV7hXWH4gQ8";
const feedbackUrl = "https://forms.gle/qqwyvQ2wFDUZEk8bA";
const skillPerformanceLabels = {
  vocabulary: "Vocabulary",
  situation: "Situation",
  expression: "Expression",
  reading: "Reading"
};
const completeSkillPerformanceLabels = {
  vocabulary: "字彙",
  situation: "情境理解",
  expression: "回應理解",
  reading: "閱讀理解"
};

const defaultProgress = {
  totalXp: 0,
  readiness: 0,
  lastAttempt: null,
  lastMissionAttempt: null,
  lastReviewAttempt: null,
  completedMissions: [],
  wrongQuestionIds: [],
  guessedQuestionIds: [],
  activeSession: null,
  christmasBonusReview: null,
  skillXp: {
    vocabulary: 0,
    reading: 0,
    situation: 0,
    expression: 0
  }
};

const state = {
  screen: "loading",
  currentQuestion: 0,
  selectedAnswer: null,
  guessedCurrent: false,
  answers: [],
  activeQuestions: [],
  reviewMode: false,
  missionMode: "normal",
  attemptId: "",
  xp: 0,
  readiness: 0,
  missionLoaded: false,
  errorMessage: "",
  questionStartTime: null,
  missionStartTime: null,
  miniReview: null,
  bonusReview: null,
  progress: loadProgress()
};

const app = document.getElementById("app");
let pageViewTracked = false;

function getFreshDefaultProgress() {
  return JSON.parse(JSON.stringify(defaultProgress));
}

function maybeMigrateEarlyAccessGroceryProgress() {
  if (!runtimeConfig.migrateEarlyAccessGroceryProgress) return;
  if (missionId !== "grocery_store") return;
  if (progressStoragePrefix) return;

  try {
    if (localStorage.getItem(storageKey)) return;

    const earlyAccessStorageKey = `earlyAccess_${baseStorageKey}`;
    const earlyAccessProgress = localStorage.getItem(earlyAccessStorageKey);
    if (!earlyAccessProgress) return;

    JSON.parse(earlyAccessProgress);
    localStorage.setItem(storageKey, earlyAccessProgress);
  } catch (error) {
    console.warn("Early Access Grocery progress migration skipped:", error);
  }
}

function maybeMigrateEarlyAccessRentingProgress() {
  if (!runtimeConfig.migrateEarlyAccessRentingProgress) return;
  if (missionId !== "renting_apartment") return;
  if (progressStoragePrefix) return;

  try {
    if (localStorage.getItem(storageKey)) return;

    const earlyAccessStorageKey = `earlyAccess_${baseStorageKey}`;
    const earlyAccessProgress = localStorage.getItem(earlyAccessStorageKey);
    if (!earlyAccessProgress) return;

    JSON.parse(earlyAccessProgress);
    localStorage.setItem(storageKey, earlyAccessProgress);
  } catch (error) {
    console.warn("Early Access Renting progress migration skipped:", error);
  }
}

function getRememberedEarlyAccessMissionIds() {
  try {
    const storedMissionIds = JSON.parse(localStorage.getItem(earlyAccessEligibilityStorageKey) || "[]");
    return Array.isArray(storedMissionIds)
      ? storedMissionIds.filter((id) => earlyAccessMissionIds.includes(id))
      : [];
  } catch (error) {
    return [];
  }
}

function rememberEarlyAccessMission(targetMissionId) {
  try {
    const storedMissionIds = JSON.parse(localStorage.getItem(earlyAccessEligibilityStorageKey) || "[]");
    const rememberedMissionIds = Array.isArray(storedMissionIds) ? storedMissionIds : [];
    localStorage.setItem(earlyAccessEligibilityStorageKey, JSON.stringify([...new Set([...rememberedMissionIds, targetMissionId])]));
  } catch (error) {
    // Early Access routing remains available even when localStorage is unavailable.
  }
}

function loadProgress() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return getFreshDefaultProgress();

    const parsed = JSON.parse(saved);
    const progress = {
      ...getFreshDefaultProgress(),
      ...parsed,
      skillXp: {
        ...defaultProgress.skillXp,
        ...(parsed.skillXp || {})
      },
      wrongQuestionIds: parsed.wrongQuestionIds || [],
      guessedQuestionIds: parsed.guessedQuestionIds || [],
      completedMissions: parsed.completedMissions || [],
      activeSession: parsed.activeSession || null,
      christmasBonusReview: parsed.christmasBonusReview || null
    };

    if (!progress.lastMissionAttempt && parsed.lastAttempt?.mission !== "Coffee Shop Review") {
      progress.lastMissionAttempt = parsed.lastAttempt || null;
    }

    if (!progress.lastReviewAttempt && parsed.lastAttempt?.mission === "Coffee Shop Review") {
      progress.lastReviewAttempt = parsed.lastAttempt;
    }

    return progress;
  } catch (error) {
    console.error("Progress loading failed:", error);
    return getFreshDefaultProgress();
  }
}

function saveProgress() {
  localStorage.setItem(storageKey, JSON.stringify(state.progress));
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function normalizeVocabularyText(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function createVocabularyId(french, meaning) {
  return `${normalizeVocabularyText(french)}::${normalizeVocabularyText(meaning)}`;
}

function parseVocabularyItems(question) {
  return String(question.vocabulary || "")
    .split("；")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const parts = item.split("=");
      const french = (parts.shift() || "").trim();
      const meaning = parts.join("=").trim();
      if (!french || !meaning) return null;

      return {
        id: createVocabularyId(french, meaning),
        french,
        meaning,
        missionId,
        questionId: question.id
      };
    })
    .filter(Boolean);
}

function loadSavedVocabulary() {
  try {
    const saved = localStorage.getItem(savedVocabularyStorageKey);
    if (!saved) return [];

    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter((item) => item && item.id && item.french && item.meaning);
  } catch (error) {
    console.error("Saved vocabulary loading failed:", error);
    return [];
  }
}

function saveSavedVocabulary(items) {
  localStorage.setItem(savedVocabularyStorageKey, JSON.stringify(items));
}

function isVocabularySaved(vocabularyId) {
  return loadSavedVocabulary().some((item) => item.id === vocabularyId);
}

function addSavedVocabulary(item) {
  const savedItems = loadSavedVocabulary();
  if (savedItems.some((savedItem) => savedItem.id === item.id)) return false;

  saveSavedVocabulary([
    ...savedItems,
    {
      id: item.id,
      french: item.french,
      meaning: item.meaning,
      missionId: item.missionId,
      questionId: item.questionId,
      savedAt: new Date().toISOString()
    }
  ]);
  return true;
}

function removeSavedVocabulary(vocabularyId) {
  const savedItems = loadSavedVocabulary();
  const nextItems = savedItems.filter((item) => item.id !== vocabularyId);
  if (nextItems.length === savedItems.length) return null;

  saveSavedVocabulary(nextItems);
  return savedItems.find((item) => item.id === vocabularyId) || null;
}

function createAttemptId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `attempt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function getVisitorId() {
  try {
    const savedVisitorId = localStorage.getItem(visitorIdStorageKey);
    if (savedVisitorId) return savedVisitorId;

    const visitorId = createAttemptId();
    localStorage.setItem(visitorIdStorageKey, visitorId);
    return visitorId;
  } catch (error) {
    return "";
  }
}

function getAnalyticsUrl() {
  if (isReviewEnvironment || runtimeConfig.disableAnalytics) return "";
  return window.frenchQuestLinks?.analytics || "";
}

function trackAnalyticsEvent(eventName, payload = {}) {
  const analyticsUrl = getAnalyticsUrl();
  if (!analyticsUrl) return;

  fetch(analyticsUrl, {
    method: "POST",
    mode: "no-cors",
    keepalive: true,
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      timestamp: payload.timestamp || new Date().toISOString(),
      event_name: eventName,
      visitor_id: getVisitorId(),
      attempt_id: payload.attemptId || "",
      mission_id: payload.missionId || "",
      page: payload.page || runtimeConfig.analyticsCohort || "",
      question_id: payload.questionId || "",
      question_position: payload.questionPosition ?? "",
      mission_mode: payload.missionMode || "",
      score: payload.score ?? "",
      total_questions: payload.totalQuestions ?? "",
      duration_seconds: payload.durationSeconds ?? ""
    })
  }).catch(() => {});
}

function trackVocabularyEvent(eventName, item) {
  trackAnalyticsEvent(eventName, {
    missionId: item.missionId || "",
    questionId: item.questionId || ""
  });
}

function getAttemptIdForExternalAction(options = {}) {
  if (options.attemptScope === "last-mission") {
    return getValidAttempt(state.progress.lastMissionAttempt)?.attemptId || "";
  }

  if (options.attemptScope === "active") {
    return state.progress.activeSession?.attemptId || "";
  }

  return "";
}

function trackExternalAction(type, options = {}) {
  const eventName = type === "waitlist"
    ? "early_access_clicked"
    : type === "feedback"
      ? "feedback_clicked"
      : "";
  if (!eventName) return;

  const attemptId = getAttemptIdForExternalAction(options);
  trackAnalyticsEvent(eventName, {
    attemptId,
    missionId: attemptId ? missionId : ""
  });
}

window.trackFrenchQuestExternalAction = trackExternalAction;

function trackPageViewOnce() {
  if (pageViewTracked) return;
  pageViewTracked = true;
  trackAnalyticsEvent("page_view", {
    page: runtimeConfig.analyticsPage || "home"
  });
}

function removeMissionActionParamsFromUrl() {
  if (!runtimeParams.has("start") && !runtimeParams.has("retake") && !runtimeParams.has("bonus_review")) return;
  const params = new URLSearchParams(window.location.search);
  params.delete("start");
  params.delete("retake");
  params.delete("bonus_review");
  const query = params.toString();
  const nextUrl = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
  window.history.replaceState({}, "", nextUrl);
}

function isValidMissionActiveSession(session, targetMissionId) {
  if (!session || session.version !== 1) return false;
  if (session.missionId !== targetMissionId || session.mode !== "mission") return false;
  if (!["question", "feedback"].includes(session.screen)) return false;
  if (!Array.isArray(session.activeQuestions) || session.activeQuestions.length === 0) return false;
  if (!Array.isArray(session.answers)) return false;
  if (!Number.isInteger(session.currentQuestion)) return false;
  if (session.currentQuestion < 0 || session.currentQuestion >= session.activeQuestions.length) return false;

  const knownQuestionIds = targetMissionId === missionId
    ? new Set(questions.map((question) => question.id))
    : null;
  const hasValidQuestions = session.activeQuestions.every((question) => (
    question &&
    (!knownQuestionIds || knownQuestionIds.has(question.id)) &&
    Array.isArray(question.options) &&
    Number.isInteger(question.correctIndexOverride)
  ));
  if (!hasValidQuestions) return false;

  if (session.screen === "feedback" && session.answers.length !== session.currentQuestion + 1) return false;
  if (session.screen === "question" && session.answers.length > session.currentQuestion) return false;

  return true;
}

function isValidActiveSession(session) {
  return isValidMissionActiveSession(session, missionId);
}

function saveActiveSession() {
  if (state.reviewMode || !["question", "feedback"].includes(state.screen) || state.activeQuestions.length === 0) return;

  const now = new Date().toISOString();
  const existingSession = state.progress.activeSession;
  const attemptId = state.attemptId || existingSession?.attemptId || createAttemptId();
  const isSameAttempt = existingSession?.attemptId === attemptId;
  const existingAnalytics = isSameAttempt ? existingSession?.analytics : null;

  state.attemptId = attemptId;
  state.progress.activeSession = {
    version: 1,
    missionId,
    mode: "mission",
    attemptId,
    screen: state.screen,
    currentQuestion: state.currentQuestion,
    selectedAnswer: state.selectedAnswer,
    guessedCurrent: state.guessedCurrent,
    answers: state.answers,
    activeQuestions: state.activeQuestions,
    xp: state.xp,
    missionMode: state.missionMode,
    analytics: {
      missionStartedSent: Boolean(existingAnalytics?.missionStartedSent),
      missionCompletedSent: Boolean(existingAnalytics?.missionCompletedSent),
      questionAnsweredKeys: Array.isArray(existingAnalytics?.questionAnsweredKeys)
        ? existingAnalytics.questionAnsweredKeys
        : []
    },
    startedAt: isSameAttempt ? existingSession.startedAt || now : now,
    updatedAt: now
  };
  saveProgress();
}

function clearActiveSession() {
  state.progress.activeSession = null;
}

function restoreActiveSession() {
  const session = state.progress.activeSession;
  if (!isValidActiveSession(session)) {
    if (session) {
      clearActiveSession();
      saveProgress();
    }
    return false;
  }

  state.screen = session.screen;
  state.currentQuestion = session.currentQuestion;
  state.selectedAnswer = session.selectedAnswer;
  state.guessedCurrent = Boolean(session.guessedCurrent);
  state.answers = session.answers;
  state.activeQuestions = session.activeQuestions;
  state.reviewMode = false;
  state.missionMode = session.missionMode || "normal";
  state.attemptId = session.attemptId || createAttemptId();
  state.xp = Number(session.xp) || 0;
  state.missionStartTime = session.startedAt ? Date.parse(session.startedAt) : Date.now();
  state.questionStartTime = Date.now();
  saveActiveSession();
  return true;
}

function updateActiveSessionAnalyticsFlag(flagName) {
  const session = state.progress.activeSession;
  if (!session || session.attemptId !== state.attemptId) return false;

  session.analytics = {
    ...session.analytics,
    missionStartedSent: Boolean(session.analytics?.missionStartedSent),
    missionCompletedSent: Boolean(session.analytics?.missionCompletedSent),
    [flagName]: true
  };
  saveProgress();
  return true;
}

function trackMissionStartedOnce() {
  const session = state.progress.activeSession;
  if (!session || session.analytics?.missionStartedSent) return;

  updateActiveSessionAnalyticsFlag("missionStartedSent");
  trackAnalyticsEvent("mission_started", {
    attemptId: session.attemptId,
    missionId,
    missionMode: session.missionMode || "normal"
  });
}

function trackMissionCompletedOnce({ score, totalQuestions, durationSeconds }) {
  const session = state.progress.activeSession;
  if (!session || session.analytics?.missionCompletedSent) return;

  updateActiveSessionAnalyticsFlag("missionCompletedSent");
  trackAnalyticsEvent("mission_completed", {
    attemptId: session.attemptId,
    missionId,
    missionMode: session.missionMode || "normal",
    score,
    totalQuestions,
    durationSeconds
  });
}

function getCurrentMissionMode() {
  if (state.reviewMode) return "review";
  return state.missionMode || "normal";
}

function trackQuestionAnsweredOnce(question, questionPosition) {
  const questionAnsweredKey = `${questionPosition}:${question.id}`;
  const session = state.progress.activeSession;

  if (!state.reviewMode && session?.attemptId === state.attemptId) {
    const answeredKeys = Array.isArray(session.analytics?.questionAnsweredKeys)
      ? session.analytics.questionAnsweredKeys
      : [];
    if (answeredKeys.includes(questionAnsweredKey)) return;

    session.analytics = {
      ...session.analytics,
      missionStartedSent: Boolean(session.analytics?.missionStartedSent),
      missionCompletedSent: Boolean(session.analytics?.missionCompletedSent),
      questionAnsweredKeys: [...answeredKeys, questionAnsweredKey]
    };
    saveProgress();
  }

  trackAnalyticsEvent("question_answered", {
    attemptId: state.attemptId || "",
    missionId,
    questionId: question.id,
    questionPosition,
    missionMode: getCurrentMissionMode()
  });
}

function uniqueIds(ids) {
  return [...new Set(ids.filter(Boolean))];
}

function getValidAttempt(attempt) {
  return attempt && Number(attempt.total) > 0 ? attempt : null;
}

async function loadMissionData() {
  try {
    const missionDataPath = runtimeConfig.missionDataPaths?.[missionId] || missionConfig.dataPath;
    const response = await fetch(missionDataPath);
    if (!response.ok) throw new Error("Mission data request failed.");

    const data = await response.json();
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error("Mission data is empty.");
    }

    questions = data;
    state.missionLoaded = true;
    state.readiness = state.progress.readiness || 0;
    if (shouldOpenChristmasBonusReview && missionId === "christmas_challenge" && hasChristmasBonusReviewRecord()) {
      removeMissionActionParamsFromUrl();
      trackPageViewOnce();
      startChristmasBonusReview();
      return;
    }

    const restored = shouldRetakeMission ? false : restoreActiveSession();

    if (shouldAutoStartMission || shouldRetakeMission) removeMissionActionParamsFromUrl();

    if (!restored && shouldAutoStartMission && isMissionDirectlyAccessible(missionId)) {
      trackPageViewOnce();
      startMission({ randomizeQuestions: shouldRetakeMission, randomizeOptions: shouldRetakeMission, reviewMode: false });
      return;
    }

    state.screen = restored ? state.screen : "home";
    render();
  } catch (error) {
    console.error("Mission loading failed:", error);
    state.missionLoaded = false;
    state.errorMessage = error instanceof Error ? error.message : String(error);
    state.screen = "error";
    render();
  }
}

function render() {
  if (state.screen === "loading") renderLoading();
  if (state.screen === "error") renderError();
  if (state.screen === "home") renderHome();
  if (state.screen === "question") renderQuestion();
  if (state.screen === "feedback") renderFeedback();
  if (state.screen === "complete") renderComplete();
  if (state.screen === "bonus-review-home") renderChristmasBonusReviewHome();
  if (state.screen === "bonus-review-question") renderChristmasBonusReviewQuestion();
  if (state.screen === "bonus-review-feedback") renderChristmasBonusReviewFeedback();
  if (state.screen === "bonus-review-bonus-question") renderChristmasBonusReviewBonusQuestion();
  if (state.screen === "bonus-review-bonus-feedback") renderChristmasBonusReviewBonusFeedback();
  if (state.screen === "bonus-review-result") renderChristmasBonusReviewResult();
  if (state.screen === "mini-review") renderChristmasMiniReview();
  if (state.screen === "bonus-question") renderChristmasBonusQuestion();
  if (state.screen === "bonus-feedback") renderChristmasBonusFeedback();
  if (state.screen === "mini-review-complete") renderChristmasMiniReviewComplete();
  if (state.screen === "vocabulary") renderMyVocabulary();
}

function renderLoading() {
  app.innerHTML = `
    <section class="panel mission-card">
      <p class="eyebrow">${isReviewEnvironment ? "Review Staging" : "Loading Mission"}</p>
      <h2>${missionConfig.title}</h2>
      <p>Preparing your TEF Canada practice mission.</p>
    </section>
  `;
}

function renderError() {
  app.innerHTML = `
    <section class="panel mission-card">
      <p class="eyebrow">Mission Data</p>
      <h2>Unable to load</h2>
      <p>Unable to load mission data. Please try again.</p>
      <p>Debug: ${state.errorMessage}</p>
    </section>
  `;
}

function getActiveQuestions() {
  return state.activeQuestions.length ? state.activeQuestions : questions;
}

function getScore() {
  return state.answers.filter((answer) => answer.isCorrect).length;
}

function getWrongAnswers() {
  return state.answers.filter((answer) => !answer.isCorrect);
}

function getGuessedAnswers() {
  return state.answers.filter((answer) => answer.guessed);
}

function getTotalAnswerTimeMs() {
  return state.answers.reduce((total, answer) => total + (answer.timeSpentMs || 0), 0);
}

function calculateSkillPerformance(answers) {
  const performance = Object.fromEntries(
    Object.keys(skillPerformanceLabels).map((skill) => [
      skill,
      { correct: 0, total: 0, percent: null }
    ])
  );

  answers.forEach((answer) => {
    const skill = answer.skill || "vocabulary";
    if (!performance[skill]) return;
    performance[skill].total += 1;
    if (answer.isCorrect) performance[skill].correct += 1;
  });

  Object.values(performance).forEach((result) => {
    result.percent = result.total ? Math.round((result.correct / result.total) * 100) : null;
  });

  return performance;
}

function getSkillPerformanceTiles(skillPerformance, labels = skillPerformanceLabels) {
  if (!skillPerformance) return [];

  return Object.entries(labels).map(([skill, label]) => {
    const result = skillPerformance[skill] || { correct: 0, total: 0, percent: null };
    return {
      label,
      value: result.total ? `${result.percent}%` : "Not practiced"
    };
  });
}

function getCorrectIndex(question) {
  if (typeof question.correctIndexOverride === "number") return question.correctIndexOverride;
  if (typeof question.answer === "number") return question.answer;

  const answerMap = {
    A: 0,
    B: 1,
    C: 2,
    D: 3
  };

  return answerMap[String(question.answer).trim().toUpperCase()];
}

function shuffleArray(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

function shuffleQuestionsWithinSections(items) {
  const sections = [];

  items.forEach((question) => {
    const previousSection = sections[sections.length - 1];
    if (!previousSection || previousSection.part !== question.part) {
      sections.push({ part: question.part, questions: [question] });
      return;
    }

    previousSection.questions.push(question);
  });

  return sections.flatMap((section) => shuffleArray(section.questions));
}

function prepareQuestionForSession(question, randomizeOptions = false) {
  if (!randomizeOptions) {
    return {
      ...question,
      options: [...question.options],
      correctIndexOverride: getCorrectIndex(question)
    };
  }

  const correctOption = question.options[getCorrectIndex(question)];
  const shuffledOptions = shuffleArray(question.options);

  return {
    ...question,
    options: shuffledOptions,
    correctIndexOverride: shuffledOptions.indexOf(correctOption)
  };
}

function prepareQuestionsForSession(sourceQuestions, { randomizeQuestions = false, randomizeOptions = false, randomizeWithinSections = false } = {}) {
  const prepared = sourceQuestions.map((question) => prepareQuestionForSession(question, randomizeOptions));
  if (randomizeQuestions && randomizeWithinSections) return shuffleQuestionsWithinSections(prepared);
  return randomizeQuestions ? shuffleArray(prepared) : prepared;
}

function formatDateTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatDuration(milliseconds) {
  const totalSeconds = Math.max(0, Math.round((milliseconds || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (minutes === 0) return `${seconds}s`;
  return `${minutes}m ${seconds}s`;
}

function formatFrenchNumberSpacing(text) {
  const value = String(text);
  if (missionId !== "renting_apartment") return value;

  return value
    .replace(/(\d) (?=\d{3}\s*\$)/g, "$1\u202f")
    .replace(/(\d) \$/g, "$1\u00a0$");
}

function getReviewQuestions() {
  const ids = uniqueIds([
    ...state.progress.wrongQuestionIds,
    ...state.progress.guessedQuestionIds
  ]);

  return questions.filter((question) => ids.includes(question.id));
}

function getResumeLabel() {
  const session = state.progress.activeSession;
  if (!isValidActiveSession(session)) return "";
  return `繼續 ${missionConfig.title}（第 ${session.currentQuestion + 1} 題）`;
}

function getMissionProgressStorageKey(targetMissionId) {
  const targetBaseStorageKey = targetMissionId === "coffee_shop"
    ? "frenchQuestProgressV03"
    : `frenchQuestProgressV03_${targetMissionId}`;
  return `${progressStoragePrefix}${targetBaseStorageKey}`;
}

function getMissionCardProgress(targetMissionId) {
  if (targetMissionId === missionId) return state.progress;

  try {
    const saved = localStorage.getItem(getMissionProgressStorageKey(targetMissionId));
    if (!saved) return getFreshDefaultProgress();
    const parsed = JSON.parse(saved);
    return {
      ...getFreshDefaultProgress(),
      ...parsed,
      completedMissions: parsed.completedMissions || [],
      activeSession: parsed.activeSession || null
    };
  } catch (error) {
    return getFreshDefaultProgress();
  }
}

function hasCompletedChristmasBonusReview(progress) {
  const store = progress?.christmasBonusReview;
  if (store?.attempts && typeof store.attempts === "object") {
    const attemptId = store.currentAttemptId || progress.lastMissionAttempt?.attemptId;
    const record = attemptId ? store.attempts[attemptId] : null;
    if (record && Array.isArray(record.originalAnswers)) return true;
  }
  return progress?.lastMissionAttempt?.mission === missionConfigs.christmas_challenge.title;
}

function openChristmasBonusReviewFromHome() {
  window.location.href = getMissionUrl("christmas_challenge", { bonusReview: true });
}

function getMissionCardCta(targetMissionId) {
  if (!isMissionVisibleOnHome(targetMissionId)) return null;

  const progress = getMissionCardProgress(targetMissionId);
  if (isValidMissionActiveSession(progress.activeSession, targetMissionId)) return "Continue";
  if (progress.completedMissions.includes(targetMissionId)) return "Retake";
  return "Go";
}

function handleExternalAction(type, options = {}) {
  trackExternalAction(type, options);

  if (type === "waitlist" && waitlistUrl !== "#") {
    window.open(waitlistUrl, "_blank", "noopener,noreferrer");
    return;
  }

  if (type === "feedback" && feedbackUrl !== "#") {
    window.open(feedbackUrl, "_blank", "noopener,noreferrer");
    return;
  }

  const message = type === "waitlist"
    ? "Waitlist form is coming next. For now, French Quest is in private testing."
    : "Feedback form is coming next. For now, please send feedback directly to Shanna.";

  alert(message);
}

function attachLaunchButtons() {
  document.querySelectorAll("[data-action='waitlist']").forEach((button) => {
    button.addEventListener("click", () => handleExternalAction("waitlist", { attemptScope: button.dataset.attemptScope || "" }));
  });

  document.querySelectorAll("[data-action='feedback']").forEach((button) => {
    button.addEventListener("click", () => handleExternalAction("feedback", { attemptScope: button.dataset.attemptScope || "" }));
  });
}

function getMissionUrl(targetMissionId, options = {}) {
  const params = new URLSearchParams(window.location.search);
  params.set("mission", targetMissionId);
  if (options.start) params.set("start", "1");
  if (!options.start) params.delete("start");
  if (options.retake) params.set("retake", "1");
  if (!options.retake) params.delete("retake");
  if (options.bonusReview) params.set("bonus_review", "1");
  if (!options.bonusReview) params.delete("bonus_review");
  if (isReviewEnvironment && !params.get("environment")) params.set("environment", runtimeEnvironment);
  return `${window.location.pathname}?${params.toString()}`;
}

function isMissionPublic(targetMissionId) {
  return publicMissionIds.includes(targetMissionId);
}

function isMissionVisibleOnHome(targetMissionId) {
  return isMissionPublic(targetMissionId) || rememberedEarlyAccessMissionIds.includes(targetMissionId);
}

function isMissionDirectlyAccessible(targetMissionId) {
  return directlyAccessibleMissionIds.includes(targetMissionId);
}

function startOrOpenMission(targetMissionId, options = {}) {
  if (targetMissionId === missionId) {
    if (!options.forceNew && restoreActiveSession()) {
      render();
      return;
    }

    startMission(options);
    return;
  }

  window.location.href = getMissionUrl(targetMissionId, { start: true, retake: options.retake });
}

function renderStagingNotice() {
  if (!isReviewEnvironment) return "";

  const reviewDescription = missionId === "christmas_challenge"
    ? "這是 Christmas Challenge 的隔離 review build。最終內容與 Bonus Review 均在此驗收，analytics 已停用。"
    : "這是 Coffee Shop 與 Grocery Store 的整合測試站，與 production 分離，不會送出正式 analytics。";

  return `
    <section class="panel info-panel">
      <p class="eyebrow">Review Staging</p>
      <h2>Integrated mission review site.</h2>
      <p>${reviewDescription}</p>
    </section>
  `;
}

function renderHome() {
  const lastMissionAttempt = getValidAttempt(state.progress.lastMissionAttempt);
  const lastReviewAttempt = getValidAttempt(state.progress.lastReviewAttempt);
  const skillTiles = missionId === "christmas_challenge" ? [] : getSkillPerformanceTiles(lastMissionAttempt?.skillPerformance);
  const reviewCount = getReviewQuestions().length;
  const hasChristmasBonusReview = hasCompletedChristmasBonusReview(getMissionCardProgress("christmas_challenge"));
  const isGroceryPlayable = isMissionPublic("grocery_store");
  const isBankingVisible = isMissionVisibleOnHome("banking");
  const isRentingPlayable = isMissionPublic("renting_apartment");
  const isChristmasVisible = isMissionVisibleOnHome("christmas_challenge");
  const coffeeCardCta = getMissionCardCta("coffee_shop");
  const groceryCardCta = getMissionCardCta("grocery_store");
  const bankingCardCta = getMissionCardCta("banking");
  const rentingCardCta = getMissionCardCta("renting_apartment");
  const christmasCardCta = getMissionCardCta("christmas_challenge");
  const currentMissionLabel = missionConfig.title;

  app.innerHTML = `
    <section class="panel launch-hero">
      <p class="eyebrow">${isReviewEnvironment ? "Review Staging" : "Launch Version 1"}</p>
      <h2>Practice French for TEF Canada through real-life <span class="keep-together">Canadian scenarios.</span></h2>
      <p class="launch-copy">為中文使用者設計的 TEF Canada 法文情境練習工具。</p>
      <p class="launch-copy">從零開始的 TEF Canada 情境入門；更高程度內容陸續推出。</p>
      <p class="launch-copy">French Quest helps TEF Canada learners practise everyday French for real situations: coffee, groceries, banking, renting an apartment, and seasonal life in Canada.</p>
      <div class="launch-points">
        <span>Original TEF-style questions</span>
        <span>Wrong-answer review</span>
        <span>Guessed-question tracking</span>
        <span>Timed practice</span>
      </div>
      <div class="actions launch-actions">
        <button class="primary-btn" id="heroStartMission" ${state.missionLoaded ? "" : "disabled"}>開始第一個任務</button>
        <button class="secondary-btn" data-action="waitlist">接收新任務通知</button>
      </div>
    </section>

    ${isChristmasVisible ? `
      <button class="panel christmas-banner" data-mission-launch="christmas_challenge" data-mission-action="${christmasCardCta.toLowerCase()}" type="button" aria-label="Christmas in Canada — ${christmasCardCta}">
        <span class="christmas-banner-tree" aria-hidden="true">🎄</span>
        <span class="christmas-banner-copy"><span class="eyebrow">SEASONAL SPECIAL</span><strong>Christmas in Canada</strong><span>加拿大聖誕生活</span><small>A1–A2</small></span>
        <span class="christmas-banner-cta">${christmasCardCta}</span>
      </button>
    ` : ""}

    <section class="screen home-grid">
      <div class="panel journey">
        <div class="journey-title">
          <div>
            <p class="eyebrow">Canada Journey</p>
            <h2>Canada</h2>
          </div>
          <div class="leaf" aria-hidden="true">MAPLE</div>
        </div>

        <div class="route" aria-label="Canada Journey">
          <div class="route-stop">
            <div class="route-icon" aria-hidden="true">CA</div>
            <p class="route-name">Canada</p>
            <span class="route-state">Start</span>
          </div>
          <div class="route-arrow" aria-hidden="true">|</div>
          <div class="route-stop ready">
            <div class="route-icon" aria-hidden="true">CUP</div>
            <p class="route-name">Coffee Shop Mission</p>
            <button class="route-go" data-mission-launch="coffee_shop" data-mission-action="${coffeeCardCta.toLowerCase()}" type="button">${coffeeCardCta}</button>
          </div>
          <div class="route-arrow" aria-hidden="true">|</div>
          <div class="route-stop ${isGroceryPlayable ? "ready" : ""}">
            <div class="route-icon" aria-hidden="true">BAG</div>
            <div>
              <p class="route-name">Grocery Store</p>
              <p class="route-preview">Practice grocery signs, discounts, checkout, and simple staff questions.</p>
              <ul class="route-preview-list">
                <li>discounts</li>
                <li>self-checkout</li>
                <li>reusable bags</li>
              </ul>
            </div>
            ${isGroceryPlayable
              ? `<button class="route-go" data-mission-launch="grocery_store" data-mission-action="${groceryCardCta.toLowerCase()}" type="button">${groceryCardCta}</button>`
              : `<span class="route-state">Coming Soon</span>`}
          </div>
          ${isBankingVisible ? `
            <div class="route-arrow" aria-hidden="true">|</div>
            <div class="route-stop ready">
              <div class="route-icon" aria-hidden="true">$</div>
              <div>
                <p class="route-name">Banking</p>
                <p class="route-preview">Practice French for everyday banking situations, account services, and questions at the service counter.</p>
                <ul class="route-preview-list">
                  <li>appointments</li>
                  <li>cards and accounts</li>
                  <li>documents</li>
                </ul>
              </div>
              <button class="route-go" data-mission-launch="banking" data-mission-action="${bankingCardCta.toLowerCase()}" type="button">${bankingCardCta}</button>
            </div>
          ` : ""}
          <div class="route-arrow" aria-hidden="true">|</div>
          <div class="route-stop ${isRentingPlayable ? "ready" : ""}">
            <div class="route-icon" aria-hidden="true">APT</div>
            <div>
              <p class="route-name">Renting an Apartment</p>
              <p class="route-preview">Practice French for apartment viewings, rent, utilities, and communicating with a landlord.</p>
            </div>
            ${isRentingPlayable
              ? `<button class="route-go" data-mission-launch="renting_apartment" data-mission-action="${rentingCardCta.toLowerCase()}" type="button">${rentingCardCta}</button>`
              : `<span class="route-state">Coming Soon</span>`}
          </div>
          ${isChristmasVisible ? `
            <div class="route-arrow" aria-hidden="true">|</div>
            <div class="route-stop ready christmas-route-stop">
              <div class="route-icon christmas-route-icon" aria-hidden="true">🎄</div>
              <div>
                <p class="route-name">Christmas in Canada｜加拿大聖誕生活</p>
                <p class="route-preview">Practice practical French for a Canadian Christmas season.</p>
              </div>
              <button class="route-go" data-mission-launch="christmas_challenge" data-mission-action="${christmasCardCta.toLowerCase()}" type="button">${christmasCardCta}</button>
            </div>
          ` : ""}
        </div>

        ${(reviewCount || hasChristmasBonusReview) ? `<div class="mission-secondary-actions">
          ${reviewCount ? `<button class="secondary-btn" id="reviewMission">複習累積 Weak Spots：${reviewCount} 題</button>` : ""}
          ${hasChristmasBonusReview ? `<button class="secondary-btn" id="openChristmasBonusReviewFromHome">🎁 聖誕加碼練習</button>` : ""}
        </div>` : ""}
      </div>

      <div class="panel progress-panel" style="display: flex; flex-direction: column; gap: 16px;">
        <div class="stat-card">
          <span class="stat-label">My Vocabulary</span>
          <strong>${loadSavedVocabulary().length}</strong>
          <p class="next-step">收藏你想再複習的單字，建立自己的單字清單。</p>
          <p class="next-step">答題後點選 ☆ 即可收藏。</p>
          <button class="route-go vocabulary-cta" id="openMyVocabulary" type="button">My Vocabulary</button>
        </div>
        <div class="stat-card">
          <span class="stat-label">Mission XP</span>
          <strong>${state.progress.totalXp || 0}</strong>
          <p class="next-step">XP earned in this mission.</p>
        </div>
        ${skillTiles.length ? `
          <p class="next-step">Skill performance from your latest full mission.</p>
          <div class="skill-grid">
            ${skillTiles.map((tile) => `
              <div class="skill-tile">
                <span>${tile.label}</span>
                <strong>${tile.value}</strong>
              </div>
            `).join("")}
          </div>
        ` : `
          <p class="next-step">Complete a full mission to see skill performance.</p>
        `}
        ${lastMissionAttempt ? `
          <div class="stat-card">
            <span class="stat-label">Last Mission Attempt</span>
            <strong>${lastMissionAttempt.score} / ${lastMissionAttempt.total}</strong>
            <p class="next-step">${currentMissionLabel} · ${formatDateTime(lastMissionAttempt.completedAt)} · Wrong: ${lastMissionAttempt.wrongCount} · Guessed: ${lastMissionAttempt.guessedCount} · Time: ${formatDuration(lastMissionAttempt.totalTimeMs)}</p>
          </div>
        ` : `
          <p class="next-step">Complete this mission to see its performance summary.</p>
        `}
        ${lastReviewAttempt ? `
          <div class="stat-card">
            <span class="stat-label">Last Review</span>
            <strong>${lastReviewAttempt.score} / ${lastReviewAttempt.total}</strong>
            <p class="next-step">${formatDateTime(lastReviewAttempt.completedAt)} · Wrong: ${lastReviewAttempt.wrongCount} · Guessed: ${lastReviewAttempt.guessedCount} · Time: ${formatDuration(lastReviewAttempt.totalTimeMs)}</p>
          </div>
        ` : ""}
      </div>
    </section>

    <section class="screen launch-grid">
      ${renderStagingNotice()}
      <div class="panel info-panel">
        <p class="eyebrow">About French Quest</p>
        <h2>Built for practical TEF Canada preparation.</h2>
        <p>French Quest is for learners who want more than grammar drills. Each mission uses simple real-life situations to practice vocabulary, reading, responses, and test-style thinking.</p>
      </div>

      <div class="panel info-panel roadmap-teaser">
        <p class="eyebrow">Roadmap</p>
        <h2>Listening Practice</h2>
        <p>Train your TEF listening skills with real-life audio scenarios.</p>
        <span class="route-state">Coming Soon</span>
      </div>

      <div class="panel info-panel">
        <p class="eyebrow">Mission Updates</p>
        <h2>More missions are on the way.</h2>
        <p>Coffee Shop, Grocery Store, Banking, Renting an Apartment, and the Christmas Challenge are available free. Join the update list to hear when new TEF practice missions are added.</p>
        <p>目前 Coffee Shop、Grocery Store、Banking、Renting an Apartment 與 Christmas Challenge 開放免費練習；更多任務將陸續推出。</p>
        <p>本站會記錄不含姓名或 Email 的使用統計，用來改善內容與使用體驗。</p>
        <p>Your email will only be used for French Quest updates. 有任何問題，歡迎來信 <a href="mailto:bonjour.frenchquest@gmail.com">bonjour.frenchquest@gmail.com</a>。</p>
        <div class="actions">
          <button class="primary-btn" data-action="waitlist">接收新任務通知</button>
        </div>
      </div>

      <div class="panel info-panel disclaimer-panel">
        <p class="eyebrow">Disclaimer</p>
        <h2>Independent practice tool.</h2>
        <p>French Quest is an independent TEF Canada practice tool. All questions are original and created for learning purposes. French Quest is not affiliated with or endorsed by TEF, Le français des affaires, or any official testing organization. Practice progress indicators are for practice only and do not guarantee official scores.</p>
      </div>
    </section>
  `;

  trackPageViewOnce();
  attachLaunchButtons();

  if (state.missionLoaded) {
    document.getElementById("heroStartMission").addEventListener("click", () => startOrOpenMission(missionId, { randomizeQuestions: false, randomizeOptions: false, reviewMode: false }));
    document.querySelectorAll("[data-mission-launch]").forEach((button) => {
      button.addEventListener("click", () => {
        const isRetake = button.dataset.missionAction === "retake";
        startOrOpenMission(button.dataset.missionLaunch, {
          forceNew: isRetake,
          retake: isRetake,
          randomizeQuestions: isRetake,
          randomizeOptions: isRetake,
          reviewMode: false
        });
      });
    });

    const reviewButton = document.getElementById("reviewMission");
    if (reviewButton) reviewButton.addEventListener("click", startReviewMode);

    const christmasBonusReviewButton = document.getElementById("openChristmasBonusReviewFromHome");
    if (christmasBonusReviewButton) christmasBonusReviewButton.addEventListener("click", openChristmasBonusReviewFromHome);

    document.getElementById("openMyVocabulary").addEventListener("click", () => {
      trackAnalyticsEvent("my_vocabulary_opened");
      state.screen = "vocabulary";
      render();
    });
  }
}

function renderMyVocabulary() {
  const savedItems = loadSavedVocabulary();

  app.innerHTML = `
    <section class="panel mission-card">
      <div class="mission-head">
        <div>
          <p class="eyebrow">My Vocabulary</p>
          <h2>My Vocabulary</h2>
        </div>
      </div>

      ${savedItems.length ? `
        <div class="vocabulary-list">
          ${savedItems.map((item) => `
            <div class="vocabulary-row">
              <div>
                <strong>${escapeHtml(item.french)}</strong>
                <span>${escapeHtml(item.meaning)}</span>
              </div>
              <button class="secondary-btn compact-btn" data-remove-vocabulary="${escapeHtml(item.id)}" type="button">移除</button>
            </div>
          `).join("")}
        </div>
      ` : `
        <p class="next-step">你還沒有收藏 vocabulary。答題後可以在 Vocabulary 區按 ☆ 收藏。</p>
      `}

      <div class="actions">
        <button class="secondary-btn" id="backToHomeFromVocabulary" type="button">回到加拿大任務地圖</button>
      </div>
    </section>
  `;

  document.getElementById("backToHomeFromVocabulary").addEventListener("click", () => {
    state.screen = "home";
    render();
  });

  document.querySelectorAll("[data-remove-vocabulary]").forEach((button) => {
    button.addEventListener("click", () => {
      const removedItem = removeSavedVocabulary(button.dataset.removeVocabulary);
      if (removedItem) trackVocabularyEvent("vocab_removed", removedItem);
      renderMyVocabulary();
    });
  });
}

function startMission({ randomizeQuestions = false, randomizeOptions = false, reviewMode = false } = {}) {
  if (!state.missionLoaded || questions.length === 0) return;

  state.screen = "question";
  state.currentQuestion = 0;
  state.selectedAnswer = null;
  state.guessedCurrent = false;
  state.answers = [];
  state.xp = 0;
  state.reviewMode = reviewMode;
  state.missionMode = reviewMode ? "review" : (randomizeQuestions ? "retake" : "normal");
  state.attemptId = reviewMode ? "" : createAttemptId();
  state.activeQuestions = prepareQuestionsForSession(questions, {
    randomizeQuestions,
    randomizeOptions,
    randomizeWithinSections: !reviewMode && randomizeQuestions && missionConfig.retakeRandomization === "section"
  });
  state.missionStartTime = Date.now();
  state.questionStartTime = Date.now();
  saveActiveSession();
  trackMissionStartedOnce();
  render();
}

function startReviewMode() {
  const reviewQuestions = getReviewQuestions();
  if (!reviewQuestions.length) return;

  state.screen = "question";
  state.currentQuestion = 0;
  state.selectedAnswer = null;
  state.guessedCurrent = false;
  state.answers = [];
  state.xp = 0;
  state.reviewMode = true;
  state.missionMode = "review";
  state.attemptId = "";
  state.activeQuestions = prepareQuestionsForSession(reviewQuestions, { randomizeQuestions: true, randomizeOptions: true });
  state.missionStartTime = Date.now();
  state.questionStartTime = Date.now();
  render();
}

function renderQuestion() {
  const activeQuestions = getActiveQuestions();
  const question = activeQuestions[state.currentQuestion];
  const progress = (state.currentQuestion / activeQuestions.length) * 100;

  app.innerHTML = `
    <section class="panel mission-card ${missionConfig.seasonal ? "christmas-mission-card" : ""}">
      <div class="mission-head">
        <div>
          <p class="eyebrow">${state.reviewMode ? "Review Mode" : missionConfig.sequenceLabel}</p>
          <h2>${missionConfig.seasonal ? `<span class="festive-title-mark" aria-hidden="true">🎄</span> ${missionConfig.title}` : missionConfig.title}</h2>
        </div>
        <span class="pill">XP ${state.xp}</span>
      </div>

      <div class="question-meta">
        <span class="pill">Question ${state.currentQuestion + 1} / ${activeQuestions.length}</span>
        <span class="pill">${state.reviewMode ? "待加強題目" : "Canadian daily life"}</span>
      </div>

      <div class="meter" aria-label="Mission progress">
        <div class="meter-fill" style="--value: ${progress}%"></div>
      </div>

      ${question.scenario ? `<div class="scenario-block">${formatFrenchNumberSpacing(escapeHtml(question.scenario))}</div>` : ""}
      <p class="question-text">${formatFrenchNumberSpacing(question.question)}</p>

      <div class="options">
        ${question.options.map((option, index) => `
          <button class="option ${state.selectedAnswer === index ? "selected" : ""}" data-option="${index}" type="button">
            ${formatFrenchNumberSpacing(option)}
          </button>
        `).join("")}
      </div>

      <div class="actions">
        <button class="secondary-btn" id="missionMap" type="button">回任務地圖</button>
        <button class="secondary-btn" id="guessToggle" type="button">${state.guessedCurrent ? "Marked as guessed" : "I guessed this"}</button>
        <button class="primary-btn" id="submitAnswer" ${state.selectedAnswer === null ? "disabled" : ""}>Submit</button>
      </div>
    </section>
  `;

  document.querySelectorAll(".option").forEach((button) => {
    button.addEventListener("click", () => {
      state.selectedAnswer = Number(button.dataset.option);
      saveActiveSession();
      renderQuestion();
    });
  });

  document.getElementById("guessToggle").addEventListener("click", () => {
    state.guessedCurrent = !state.guessedCurrent;
    saveActiveSession();
    renderQuestion();
  });

  document.getElementById("missionMap").addEventListener("click", returnToJourneyMap);
  document.getElementById("submitAnswer").addEventListener("click", submitAnswer);
}

function submitAnswer() {
  const activeQuestions = getActiveQuestions();
  const question = activeQuestions[state.currentQuestion];
  const correctIndex = getCorrectIndex(question);
  const isCorrect = state.selectedAnswer === correctIndex;
  const timeSpentMs = Date.now() - (state.questionStartTime || Date.now());

  state.answers.push({
    questionId: question.id,
    skill: question.skill,
    isCorrect,
    guessed: state.guessedCurrent,
    selectedIndex: state.selectedAnswer,
    correctIndex,
    timeSpentMs
  });

  if (isCorrect) state.xp += xpPerCorrect;
  state.screen = "feedback";
  saveActiveSession();
  trackQuestionAnsweredOnce(question, state.currentQuestion + 1);
  render();
}

function renderFeedback() {
  const activeQuestions = getActiveQuestions();
  const question = activeQuestions[state.currentQuestion];
  const answer = state.answers[state.answers.length - 1];
  const correctIndex = getCorrectIndex(question);
  const correctAnswer = question.options[correctIndex];
  const selectedAnswer = question.options[answer.selectedIndex];
  const earnedXp = answer.isCorrect ? xpPerCorrect : 0;

  app.innerHTML = `
    <section class="panel mission-card">
      <div class="mission-head">
        <div>
          <p class="eyebrow">${state.reviewMode ? "Review Mode" : `${missionConfig.sequenceLabel}: ${missionConfig.title}`}</p>
          <h2>${answer.isCorrect ? "Correct" : "Incorrect"}</h2>
          <div class="review-line">
            <p><strong>Question:</strong> ${formatFrenchNumberSpacing(question.question)}</p>
            <p><strong>Your answer:</strong> ${formatFrenchNumberSpacing(selectedAnswer)}</p>
            <p><strong>Time spent:</strong> ${formatDuration(answer.timeSpentMs)}</p>
            ${answer.guessed ? `<p><strong>Marked:</strong> Guessed / Not sure</p>` : ""}
          </div>
        </div>
        <span class="pill">XP ${state.xp}</span>
      </div>

      <div class="feedback-result ${answer.isCorrect ? "correct" : "incorrect"}">
        +${earnedXp} XP
      </div>

      ${answer.isCorrect ? "" : `<p><strong>Correct answer:</strong> ${formatFrenchNumberSpacing(correctAnswer)}</p>`}
      ${question.scenario ? `<div class="scenario-block">${formatFrenchNumberSpacing(escapeHtml(question.scenario))}</div>` : ""}

      <div class="options" aria-label="Answered options">
        ${question.options.map((option, index) => {
          const className = index === correctIndex ? "correct" : index === answer.selectedIndex ? "wrong" : "";
          return `<button class="option ${className}" type="button" disabled>${formatFrenchNumberSpacing(option)}</button>`;
        }).join("")}
      </div>

      <div class="learning-notes">
        <div class="note">
          <span>Vocabulary</span>
          ${renderVocabularyItems(question)}
        </div>
        <div class="note">
          <span>Pattern</span>
          <div class="note-content">${question.pattern}</div>
        </div>
        <div class="note">
          <span>TEF Tip</span>
          <div class="note-content">${question.tef_tip || ""}</div>
        </div>
      </div>

      <div class="actions">
        <button class="secondary-btn" id="missionMap" type="button">回任務地圖</button>
        <button class="primary-btn" id="nextQuestion">Next Question</button>
      </div>
    </section>
  `;

  document.getElementById("missionMap").addEventListener("click", returnToJourneyMap);
  document.getElementById("nextQuestion").addEventListener("click", nextQuestion);
  attachVocabularyButtons(question);
}

function renderVocabularyItems(question) {
  const items = parseVocabularyItems(question);
  if (!items.length) return `<div class="note-content">${escapeHtml(question.vocabulary)}</div>`;

  return `
    <div class="vocabulary-feedback-list">
      ${items.map((item) => {
        const saved = isVocabularySaved(item.id);
        return `
          <div class="vocabulary-feedback-item">
            <button class="vocabulary-star" data-vocabulary-id="${escapeHtml(item.id)}" type="button" aria-label="${saved ? "取消收藏" : "收藏"} ${escapeHtml(item.french)}">${saved ? "★ 已收藏" : "☆ 收藏單字"}</button>
            <div>
              <strong>${escapeHtml(item.french)}</strong>
              <span>${escapeHtml(item.meaning)}</span>
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function attachVocabularyButtons(question) {
  const itemsById = new Map(parseVocabularyItems(question).map((item) => [item.id, item]));

  document.querySelectorAll("[data-vocabulary-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = itemsById.get(button.dataset.vocabularyId);
      if (!item) return;

      if (isVocabularySaved(item.id)) {
        const removedItem = removeSavedVocabulary(item.id);
        if (removedItem) trackVocabularyEvent("vocab_removed", removedItem);
      } else if (addSavedVocabulary(item)) {
        trackVocabularyEvent("vocab_saved", item);
      }

      renderFeedback();
    });
  });
}

function returnToJourneyMap() {
  saveActiveSession();
  state.screen = "home";
  state.activeQuestions = [];
  state.reviewMode = false;
  state.questionStartTime = null;
  state.missionStartTime = null;
  render();
}

function nextQuestion() {
  const activeQuestions = getActiveQuestions();

  if (state.currentQuestion === activeQuestions.length - 1) {
    finishMission();
    return;
  }

  state.currentQuestion += 1;
  state.selectedAnswer = null;
  state.guessedCurrent = false;
  state.questionStartTime = Date.now();
  state.screen = "question";
  saveActiveSession();
  render();
}

function getChristmasMiniReviewSelection() {
  const miniReviewConfig = missionConfig.miniReview;
  if (!miniReviewConfig) return null;

  const answer = state.answers.find((item) => !item.isCorrect)
    || state.answers.find((item) => item.guessed)
    || null;
  const questionId = answer?.questionId || miniReviewConfig.defaultQuestionId;
  const question = questions.find((item) => item.id === questionId);
  if (!question) return null;

  const category = question.review_category;
  const bonusId = miniReviewConfig.bonusByCategory?.[category];
  if (!category || !bonusId) return null;

  return { question, category, bonusId, reason: answer ? (answer.isCorrect ? "guessed" : "wrong") : "default" };
}

async function startChristmasMiniReview() {
  const selection = getChristmasMiniReviewSelection();
  if (!selection) return;

  const bonusDataPath = runtimeConfig.bonusDataPaths?.[missionId]
    || missionConfig.miniReview?.bonusDataPath;

  try {
    const response = await fetch(bonusDataPath);
    if (!response.ok) throw new Error("Bonus question request failed.");
    const bonusQuestions = await response.json();
    const bonusQuestion = bonusQuestions.find((item) => item.id === selection.bonusId);
    if (!bonusQuestion || bonusQuestion.review_category !== selection.category) {
      throw new Error("Bonus question mapping is invalid.");
    }

    state.miniReview = { ...selection, bonusQuestion, selectedAnswer: null, isCorrect: null };
    trackAnalyticsEvent("mini_review_opened", {
      attemptId: state.progress.lastMissionAttempt?.attemptId || "",
      missionId,
      questionId: selection.question.id,
      missionMode: `christmas_mini_review:${selection.category}`
    });
    state.screen = "mini-review";
    render();
  } catch (error) {
    console.error("Christmas mini review loading failed:", error);
  }
}

function renderChristmasMiniReview() {
  const selection = state.miniReview;
  if (!selection) {
    state.screen = "complete";
    render();
    return;
  }

  const vocabulary = parseVocabularyItems(selection.question).slice(0, 2);
  app.innerHTML = `
    <section class="panel mission-card mini-review-card">
      <p class="eyebrow">Christmas Mini Review</p>
      <h2>先複習這個重點</h2>
      <p class="next-step">${selection.reason === "wrong" ? "這題剛才答錯了，先把關鍵概念再看一次。" : selection.reason === "guessed" ? "你剛才標記為不確定，先快速確認這個概念。" : "先用一個核心概念暖身，再進入 Bonus Question。"}</p>
      <p class="question-text">${escapeHtml(selection.question.question)}</p>
      <div class="learning-notes">
        <div class="note">
          <span>Vocabulary</span>
          <div class="note-content">${vocabulary.map((item) => `<p><strong>${escapeHtml(item.french)}</strong> ${escapeHtml(item.meaning)}</p>`).join("")}</div>
        </div>
        <div class="note">
          <span>Pattern</span>
          <div class="note-content">${escapeHtml(selection.question.pattern || "")}</div>
        </div>
      </div>
      <div class="actions">
        <button class="primary-btn" id="startChristmasBonus" type="button">開始 Bonus Question</button>
        <button class="secondary-btn" id="returnFromMiniReview" type="button">回到完成頁</button>
      </div>
    </section>
  `;

  document.getElementById("startChristmasBonus").addEventListener("click", () => {
    state.screen = "bonus-question";
    render();
  });
  document.getElementById("returnFromMiniReview").addEventListener("click", () => {
    state.screen = "complete";
    render();
  });
}

function renderChristmasBonusQuestion() {
  const selection = state.miniReview;
  if (!selection) return renderChristmasMiniReview();
  const question = selection.bonusQuestion;

  app.innerHTML = `
    <section class="panel mission-card mini-review-card">
      <div class="mission-head">
        <div>
          <p class="eyebrow">Christmas Bonus Question</p>
          <h2>Bonus Challenge</h2>
        </div>
        <span class="pill">${selection.category}</span>
      </div>
      <p class="question-text">${escapeHtml(question.question)}</p>
      <div class="options bonus-options">
        ${question.options.map((option, index) => `
          <button class="option ${selection.selectedAnswer === index ? "selected" : ""}" data-bonus-option="${index}" type="button">${escapeHtml(option)}</button>
        `).join("")}
      </div>
      <div class="actions">
        <button class="secondary-btn" id="backToChristmasMiniReview" type="button">回到 Mini Review</button>
        <button class="primary-btn" id="submitChristmasBonus" ${selection.selectedAnswer === null ? "disabled" : ""} type="button">Submit</button>
      </div>
    </section>
  `;

  document.querySelectorAll("[data-bonus-option]").forEach((button) => {
    button.addEventListener("click", () => {
      state.miniReview.selectedAnswer = Number(button.dataset.bonusOption);
      renderChristmasBonusQuestion();
    });
  });
  document.getElementById("backToChristmasMiniReview").addEventListener("click", () => {
    state.screen = "mini-review";
    render();
  });
  document.getElementById("submitChristmasBonus").addEventListener("click", submitChristmasBonus);
}

function submitChristmasBonus() {
  const selection = state.miniReview;
  if (!selection || selection.selectedAnswer === null) return;

  const correctIndex = getCorrectIndex(selection.bonusQuestion);
  selection.isCorrect = selection.selectedAnswer === correctIndex;
  trackAnalyticsEvent("second_chance_answered", {
    attemptId: state.progress.lastMissionAttempt?.attemptId || "",
    missionId,
    questionId: selection.bonusQuestion.id,
    missionMode: `christmas_mini_review:${selection.category}`,
    score: selection.isCorrect ? 1 : 0,
    totalQuestions: 1
  });
  state.screen = "bonus-feedback";
  render();
}

function renderChristmasBonusFeedback() {
  const selection = state.miniReview;
  if (!selection) return renderChristmasMiniReview();
  const question = selection.bonusQuestion;
  const correctIndex = getCorrectIndex(question);

  app.innerHTML = `
    <section class="panel mission-card mini-review-card">
      <p class="eyebrow">Christmas Bonus Question</p>
      <h2>${selection.isCorrect ? "Correct" : "Almost there"}</h2>
      <p class="question-text">${escapeHtml(question.question)}</p>
      <div class="feedback-result ${selection.isCorrect ? "correct" : "incorrect"}">${selection.isCorrect ? "答對了！" : "再確認一次關鍵概念。"}</div>
      ${selection.isCorrect ? "" : `<p><strong>Correct answer:</strong> ${escapeHtml(question.options[correctIndex])}</p>`}
      <div class="options" aria-label="Answered bonus options">
        ${question.options.map((option, index) => `<button class="option ${index === correctIndex ? "correct" : index === selection.selectedAnswer ? "wrong" : ""}" type="button" disabled>${escapeHtml(option)}</button>`).join("")}
      </div>
      <div class="actions">
        <button class="primary-btn" id="completeChristmasMiniReview" type="button">繼續</button>
      </div>
    </section>
  `;

  document.getElementById("completeChristmasMiniReview").addEventListener("click", () => {
    state.screen = "mini-review-complete";
    render();
  });
}

function renderChristmasMiniReviewComplete() {
  app.innerHTML = `
    <section class="panel complete-card mini-review-card">
      <p class="eyebrow">Christmas Mini Review 完成</p>
      <h2>Joyeuses Fêtes !</h2>
      <p>謝謝你完成聖誕加碼挑戰。祝你在加拿大的冬日裡，持續累積實用法文信心。</p>
      <div class="actions">
        <button class="primary-btn" id="backToChristmasComplete" type="button">回到挑戰完成頁</button>
        <button class="secondary-btn" id="backToJourneyAfterChristmas" type="button">回到加拿大任務地圖</button>
      </div>
    </section>
  `;
  document.getElementById("backToChristmasComplete").addEventListener("click", () => {
    state.screen = "complete";
    render();
  });
  document.getElementById("backToJourneyAfterChristmas").addEventListener("click", returnToJourneyMap);
}


function getChristmasBonusReviewCategories() {
  return missionConfig.miniReview?.categories || [];
}

function getChristmasBonusReviewStore() {
  const stored = state.progress.christmasBonusReview;
  if (!stored || typeof stored !== "object" || !stored.attempts || typeof stored.attempts !== "object") {
    state.progress.christmasBonusReview = { version: 1, currentAttemptId: "", attempts: {} };
  }
  return state.progress.christmasBonusReview;
}

function getCurrentChristmasBonusReviewRecord() {
  const store = getChristmasBonusReviewStore();
  const currentAttemptId = store.currentAttemptId || state.progress.lastMissionAttempt?.attemptId;
  if (currentAttemptId && store.attempts[currentAttemptId]) return store.attempts[currentAttemptId];

  // Earlier review builds kept only a score summary. Keep their completed users
  // able to open the optional review without fabricating missing per-question data.
  const legacyAttempt = state.progress.lastMissionAttempt;
  if (missionId === "christmas_challenge" && legacyAttempt?.mission === missionConfig.title) {
    const legacyId = legacyAttempt.attemptId || "legacy-christmas-attempt";
    const record = {
      attemptId: legacyId,
      originalAnswers: [],
      completedCategories: {},
      legacySummary: true,
      completedAt: legacyAttempt.completedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    store.attempts[legacyId] = record;
    store.currentAttemptId = legacyId;
    saveProgress();
    return record;
  }
  return null;
}

function snapshotChristmasAnswers(answers) {
  return answers.map((answer) => ({
    questionId: answer.questionId,
    isCorrect: Boolean(answer.isCorrect),
    guessed: Boolean(answer.guessed),
    selectedIndex: typeof answer.selectedIndex === "number" ? answer.selectedIndex : null,
    correctIndex: typeof answer.correctIndex === "number" ? answer.correctIndex : null
  }));
}

function persistChristmasMainAttempt(attemptId, answers) {
  if (missionId !== "christmas_challenge" || !attemptId) return;
  const store = getChristmasBonusReviewStore();
  store.attempts[attemptId] = {
    attemptId,
    originalAnswers: snapshotChristmasAnswers(answers),
    completedCategories: {},
    completedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  store.currentAttemptId = attemptId;
}

function persistChristmasCategoryResult(categoryId, result) {
  const record = getCurrentChristmasBonusReviewRecord();
  if (!record) return;
  record.completedCategories = record.completedCategories || {};
  record.completedCategories[categoryId] = result;
  record.updatedAt = new Date().toISOString();
  saveProgress();
}

function hasChristmasBonusReviewRecord() {
  const record = getCurrentChristmasBonusReviewRecord();
  return Boolean(record && Array.isArray(record.originalAnswers));
}

function getChristmasCategoryPerformance(category) {
  const record = getCurrentChristmasBonusReviewRecord();
  if (record?.legacySummary) {
    return {
      total: category.questionIds.length,
      correct: null,
      incorrect: null,
      guessed: null,
      recommendation: "延伸練習",
      historyUnavailable: true
    };
  }
  const sourceAnswers = record?.originalAnswers || state.answers;
  const answersById = new Map(sourceAnswers.map((answer) => [answer.questionId, answer]));
  const answers = category.questionIds.map((id) => answersById.get(id)).filter(Boolean);
  const incorrect = answers.filter((answer) => !answer.isCorrect);
  const guessed = answers.filter((answer) => answer.isCorrect && answer.guessed);
  return {
    total: category.questionIds.length,
    correct: answers.filter((answer) => answer.isCorrect).length,
    incorrect: incorrect.length,
    guessed: guessed.length,
    recommendation: incorrect.length ? "優先複習" : guessed.length ? "建議複習" : "延伸練習"
  };
}

async function startChristmasBonusReview() {
  const bonusDataPath = runtimeConfig.bonusDataPaths?.[missionId] || missionConfig.miniReview?.bonusDataPath;
  const record = getCurrentChristmasBonusReviewRecord();
  if (!record) return;
  try {
    const response = await fetch(bonusDataPath);
    if (!response.ok) throw new Error("Bonus question request failed.");
    const bonusQuestions = await response.json();
    const categories = getChristmasBonusReviewCategories();
    const valid = categories.length === 3 && categories.every((category) => {
      const bonus = bonusQuestions.find((item) => item.id === category.bonusId);
      return bonus && bonus.review_category === category.id && category.questionIds.every((id) => questions.some((question) => question.id === id));
    });
    if (!valid) throw new Error("Christmas review mapping is invalid.");
    state.bonusReview = { bonusQuestions, completedCategories: record.completedCategories || {}, active: null };
    trackAnalyticsEvent("mini_review_opened", {
      attemptId: state.progress.lastMissionAttempt?.attemptId || "",
      missionId,
      questionId: "christmas_bonus_review",
      missionMode: "christmas_bonus_review:opened"
    });
    state.screen = "bonus-review-home";
    render();
  } catch (error) {
    console.error("Christmas bonus review loading failed:", error);
  }
}

function returnToChristmasCompletedAttempt() {
  state.reviewMode = false;
  state.missionMode = "normal";
  state.screen = "complete";
  render();
}

function renderChristmasBonusReviewHome() {
  const review = state.bonusReview;
  if (!review) {
    return returnToChristmasCompletedAttempt();
  }
  const cards = getChristmasBonusReviewCategories().map((category) => {
    const performance = getChristmasCategoryPerformance(category);
    const completed = review.completedCategories[category.id];
    return `
      <article class="bonus-category-card ${performance.incorrect ? "priority" : performance.guessed ? "suggested" : "extension"}">
        <div class="bonus-category-head">${completed ? '<span class="category-complete">已完成</span>' : ""}</div>
        <h3>${category.name}</h3>
        <p>${category.focus}</p>
        <p class="bonus-category-meta">${category.questionIds.length} 題原題＋1 題加碼題</p>
        <div class="bonus-category-stats">${performance.historyUnavailable ? "<span>過往逐題結果未儲存；可進行延伸練習。</span>" : `<span>本次主挑戰答對 ${performance.correct}/${performance.total}</span><span>本次主挑戰答錯 ${performance.incorrect}</span><span>本次主挑戰猜測 ${performance.guessed}</span>`}</div>
        <p class="bonus-recommendation">${performance.recommendation}</p>
        <button class="route-go" data-bonus-category="${category.id}" type="button">開始複習</button>
      </article>
    `;
  }).join("");
  app.innerHTML = `
    <section class="panel mission-card mini-review-card bonus-review-hub">
      <p class="eyebrow">Christmas Bonus Review</p>
      <h2>🎁 聖誕加碼練習</h2>
      <p class="next-step">根據你的答題結果，選擇你想加強的學習重點。</p>
      <p class="bonus-review-philosophy">先做，找到不會的，再把它練會。</p>
      <div class="bonus-category-grid">${cards}</div>
      <div class="actions"><button class="secondary-btn" id="exitChristmasBonusReview" type="button">回到完成頁</button></div>
    </section>
  `;
  document.querySelectorAll("[data-bonus-category]").forEach((button) => button.addEventListener("click", () => startChristmasCategoryReview(button.dataset.bonusCategory)));
  document.getElementById("exitChristmasBonusReview").addEventListener("click", () => {
    returnToChristmasCompletedAttempt();
  });
}



function startChristmasCategoryReview(categoryId) {
  const review = state.bonusReview;
  const category = getChristmasBonusReviewCategories().find((item) => item.id === categoryId);
  if (!review || !category) return;
  const record = getCurrentChristmasBonusReviewRecord();
  const answersById = new Map((record?.originalAnswers || []).map((answer) => [answer.questionId, answer]));
  const orderedIds = record?.legacySummary ? category.questionIds : [
    ...category.questionIds.filter((id) => !answersById.get(id)?.isCorrect),
    ...category.questionIds.filter((id) => answersById.get(id)?.isCorrect && answersById.get(id)?.guessed),
    ...category.questionIds.filter((id) => answersById.get(id)?.isCorrect && !answersById.get(id)?.guessed)
  ];
  const sourceQuestions = orderedIds.map((id) => questions.find((question) => question.id === id)).filter(Boolean);
  const bonusQuestion = review.bonusQuestions.find((question) => question.id === category.bonusId);
  const performance = getChristmasCategoryPerformance(category);
  review.active = {
    category,
    originalPerformance: performance,
    questions: prepareQuestionsForSession(sourceQuestions, { randomizeOptions: true }),
    bonusQuestion: prepareQuestionForSession(bonusQuestion, true),
    currentQuestion: 0,
    selectedAnswer: null,
    guessedCurrent: false,
    answers: [],
    bonusSelectedAnswer: null,
    bonusIsCorrect: null
  };
  trackAnalyticsEvent("mini_review_opened", {
    attemptId: state.progress.lastMissionAttempt?.attemptId || "",
    missionId,
    questionId: category.id,
    missionMode: `christmas_bonus_review:${category.id}:${performance.recommendation}`
  });
  state.screen = "bonus-review-question";
  render();
}

function renderChristmasBonusReviewQuestion() {
  const active = state.bonusReview?.active;
  if (!active) return renderChristmasBonusReviewHome();
  const question = active.questions[active.currentQuestion];
  app.innerHTML = `
    <section class="panel mission-card mini-review-card">
      <div class="mission-head"><div><p class="eyebrow">Christmas Bonus Review</p><h2>${active.category.name}</h2></div><span class="pill">Review ${active.currentQuestion + 1} / ${active.questions.length}</span></div>
      <div class="meter"><div class="meter-fill" style="--value: ${(active.currentQuestion / active.questions.length) * 100}%"></div></div>
      <div class="scenario-block">${formatFrenchNumberSpacing(escapeHtml(question.scenario))}</div>
      <p class="question-text">${formatFrenchNumberSpacing(escapeHtml(question.question))}</p>
      <div class="options">${question.options.map((option, index) => `<button class="option ${active.selectedAnswer === index ? "selected" : ""}" data-bonus-review-option="${index}" type="button">${formatFrenchNumberSpacing(escapeHtml(option))}</button>`).join("")}</div>
      <div class="actions">
        <button class="secondary-btn" id="exitCategoryReview" type="button">回到類別選擇</button>
        <button class="secondary-btn" id="bonusReviewGuess" type="button">${active.guessedCurrent ? "Marked as guessed" : "I guessed this"}</button>
        <button class="primary-btn" id="submitBonusReviewAnswer" ${active.selectedAnswer === null ? "disabled" : ""} type="button">Submit</button>
      </div>
    </section>
  `;
  document.querySelectorAll("[data-bonus-review-option]").forEach((button) => button.addEventListener("click", () => {
    active.selectedAnswer = Number(button.dataset.bonusReviewOption);
    render();
  }));
  document.getElementById("bonusReviewGuess").addEventListener("click", () => {
    active.guessedCurrent = !active.guessedCurrent;
    render();
  });
  document.getElementById("exitCategoryReview").addEventListener("click", () => {
    state.screen = "bonus-review-home";
    render();
  });
  document.getElementById("submitBonusReviewAnswer").addEventListener("click", submitChristmasBonusReviewAnswer);
}

function submitChristmasBonusReviewAnswer() {
  const active = state.bonusReview?.active;
  if (!active || active.selectedAnswer === null) return;
  const question = active.questions[active.currentQuestion];
  const isCorrect = active.selectedAnswer === getCorrectIndex(question);
  active.answers.push({ questionId: question.id, skill: question.skill, isCorrect, guessed: active.guessedCurrent, selectedIndex: active.selectedAnswer, correctIndex: getCorrectIndex(question) });
  trackAnalyticsEvent("question_answered", {
    attemptId: state.progress.lastMissionAttempt?.attemptId || "",
    missionId,
    questionId: question.id,
    questionPosition: active.currentQuestion + 1,
    missionMode: `christmas_bonus_review:${active.category.id}:original${active.guessedCurrent ? ":guessed" : ""}`,
    score: isCorrect ? 1 : 0,
    totalQuestions: active.questions.length
  });
  state.screen = "bonus-review-feedback";
  render();
}

function renderChristmasBonusReviewFeedback() {
  const active = state.bonusReview?.active;
  if (!active) return renderChristmasBonusReviewHome();
  const question = active.questions[active.currentQuestion];
  const answer = active.answers[active.answers.length - 1];
  const correctIndex = getCorrectIndex(question);
  app.innerHTML = `
    <section class="panel mission-card mini-review-card">
      <p class="eyebrow">Christmas Bonus Review</p>
      <h2>${answer.isCorrect ? "Correct" : "Incorrect"}</h2>
      <div class="scenario-block">${formatFrenchNumberSpacing(escapeHtml(question.scenario))}</div>
      <div class="review-line"><p><strong>Question:</strong> ${formatFrenchNumberSpacing(escapeHtml(question.question))}</p><p><strong>Your answer:</strong> ${formatFrenchNumberSpacing(escapeHtml(question.options[answer.selectedIndex]))}</p>${answer.guessed ? "<p><strong>Marked:</strong> Guessed / Not sure</p>" : ""}</div>
      ${answer.isCorrect ? "" : `<p><strong>Correct answer:</strong> ${formatFrenchNumberSpacing(escapeHtml(question.options[correctIndex]))}</p>`}
      <div class="options">${question.options.map((option, index) => `<button class="option ${index === correctIndex ? "correct" : index === answer.selectedIndex ? "wrong" : ""}" type="button" disabled>${formatFrenchNumberSpacing(escapeHtml(option))}</button>`).join("")}</div>
      <div class="learning-notes"><div class="note"><span>Vocabulary</span>${renderVocabularyItems(question)}</div><div class="note"><span>Pattern</span><div class="note-content">${escapeHtml(question.pattern || "")}</div></div><div class="note"><span>TEF Tip</span><div class="note-content">${escapeHtml(question.tef_tip || "")}</div></div></div>
      <div class="actions"><button class="primary-btn" id="nextBonusReviewQuestion" type="button">${active.currentQuestion + 1 === active.questions.length ? "進入加碼題" : "Next Question"}</button></div>
    </section>
  `;
  attachVocabularyButtons(question);
  document.getElementById("nextBonusReviewQuestion").addEventListener("click", () => {
    if (active.currentQuestion + 1 >= active.questions.length) state.screen = "bonus-review-bonus-question";
    else {
      active.currentQuestion += 1;
      active.selectedAnswer = null;
      active.guessedCurrent = false;
      state.screen = "bonus-review-question";
    }
    render();
  });
}



function renderChristmasBonusReviewBonusQuestion() {
  const active = state.bonusReview?.active;
  if (!active) return renderChristmasBonusReviewHome();
  const question = active.bonusQuestion;
  app.innerHTML = `
    <section class="panel mission-card mini-review-card">
      <div class="mission-head"><div><p class="eyebrow">Christmas Bonus Review</p><h2>加碼挑戰</h2></div></div>
      <div class="scenario-block">${formatFrenchNumberSpacing(escapeHtml(question.scenario))}</div>
      <p class="question-text">${formatFrenchNumberSpacing(escapeHtml(question.question))}</p>
      <div class="options">${question.options.map((option, index) => `<button class="option ${active.bonusSelectedAnswer === index ? "selected" : ""}" data-category-bonus-option="${index}" type="button">${formatFrenchNumberSpacing(escapeHtml(option))}</button>`).join("")}</div>
      <div class="actions"><button class="secondary-btn" id="backToCategoryQuestions" type="button">回到複習</button><button class="primary-btn" id="submitCategoryBonus" ${active.bonusSelectedAnswer === null ? "disabled" : ""} type="button">Submit</button></div>
    </section>
  `;
  document.querySelectorAll("[data-category-bonus-option]").forEach((button) => button.addEventListener("click", () => {
    active.bonusSelectedAnswer = Number(button.dataset.categoryBonusOption);
    render();
  }));
  document.getElementById("backToCategoryQuestions").addEventListener("click", () => {
    active.currentQuestion = active.questions.length - 1;
    state.screen = "bonus-review-feedback";
    render();
  });
  document.getElementById("submitCategoryBonus").addEventListener("click", submitChristmasCategoryBonus);
}

function submitChristmasCategoryBonus() {
  const active = state.bonusReview?.active;
  if (!active || active.bonusSelectedAnswer === null) return;
  active.bonusIsCorrect = active.bonusSelectedAnswer === getCorrectIndex(active.bonusQuestion);
  trackAnalyticsEvent("second_chance_answered", {
    attemptId: state.progress.lastMissionAttempt?.attemptId || "",
    missionId,
    questionId: active.bonusQuestion.id,
    questionPosition: active.questions.length + 1,
    missionMode: `christmas_bonus_review:${active.category.id}:bonus`,
    score: active.bonusIsCorrect ? 1 : 0,
    totalQuestions: 1
  });
  state.screen = "bonus-review-bonus-feedback";
  render();
}

function renderChristmasBonusReviewBonusFeedback() {
  const active = state.bonusReview?.active;
  if (!active) return renderChristmasBonusReviewHome();
  const question = active.bonusQuestion;
  const correctIndex = getCorrectIndex(question);
  app.innerHTML = `
    <section class="panel mission-card mini-review-card">
      <p class="eyebrow">Christmas Bonus Review</p>
      <h2>${active.bonusIsCorrect ? "Correct" : "Almost there"}</h2>
      <div class="scenario-block">${formatFrenchNumberSpacing(escapeHtml(question.scenario))}</div>
      <p class="question-text">${formatFrenchNumberSpacing(escapeHtml(question.question))}</p>
      <div class="feedback-result ${active.bonusIsCorrect ? "correct" : "incorrect"}">${active.bonusIsCorrect ? "答對了！" : "再確認一次關鍵概念。"}</div>
      ${active.bonusIsCorrect ? "" : `<p><strong>Correct answer:</strong> ${formatFrenchNumberSpacing(escapeHtml(question.options[correctIndex]))}</p>`}
      <div class="options">${question.options.map((option, index) => `<button class="option ${index === correctIndex ? "correct" : index === active.bonusSelectedAnswer ? "wrong" : ""}" type="button" disabled>${formatFrenchNumberSpacing(escapeHtml(option))}</button>`).join("")}</div>
      <div class="learning-notes"><div class="note"><span>Key language</span><div class="note-content">${escapeHtml(question.tested_vocabulary_pattern || "")}</div></div></div>
      <div class="actions"><button class="primary-btn" id="showBonusReviewResult" type="button">查看複習結果</button></div>
    </section>
  `;
  document.getElementById("showBonusReviewResult").addEventListener("click", () => {
    const result = {
      reviewScore: active.answers.filter((answer) => answer.isCorrect).length,
      total: active.questions.length,
      bonusCorrect: active.bonusIsCorrect,
      completedAt: new Date().toISOString()
    };
    state.bonusReview.completedCategories[active.category.id] = result;
    persistChristmasCategoryResult(active.category.id, result);
    state.screen = "bonus-review-result";
    render();
  });
}

function renderChristmasBonusReviewResult() {
  const review = state.bonusReview;
  const active = review?.active;
  if (!review || !active) return renderChristmasBonusReviewHome();
  const result = review.completedCategories[active.category.id];
  app.innerHTML = `
    <section class="panel complete-card mini-review-card">
      <p class="eyebrow">Christmas Bonus Review</p>
      <h2>${active.category.name}｜複習完成</h2>
      <div class="score-row">
        <div class="stat-card"><span class="stat-label">原本答題</span><strong>${active.originalPerformance.historyUnavailable ? "未儲存" : `${active.originalPerformance.correct}/${active.originalPerformance.total}`}</strong></div>
        <div class="stat-card"><span class="stat-label">重新練習</span><strong>${result.reviewScore}/${result.total}</strong></div>
        <div class="stat-card"><span class="stat-label">加碼挑戰</span><strong>${result.bonusCorrect ? "答對" : "答錯"}</strong></div>
      </div>
      <p class="next-step">完成這一組後，你可以選擇另一個學習重點，或回到聖誕挑戰完成頁。</p>
      <div class="actions"><button class="primary-btn" id="backToBonusReviewCategories" type="button">選擇另一個學習重點</button><button class="secondary-btn" id="leaveChristmasBonusReview" type="button">回到完成頁</button></div>
    </section>
  `;
  document.getElementById("backToBonusReviewCategories").addEventListener("click", () => {
    review.active = null;
    state.screen = "bonus-review-home";
    render();
  });
  document.getElementById("leaveChristmasBonusReview").addEventListener("click", () => {
    returnToChristmasCompletedAttempt();
  });
}


function finishMission() {
  const activeQuestions = getActiveQuestions();
  const score = getScore();
  const wrongAnswers = getWrongAnswers();
  const guessedAnswers = getGuessedAnswers();
  const correctAnswerIds = state.answers
    .filter((answer) => answer.isCorrect)
    .map((answer) => answer.questionId);
  const totalTimeMs = getTotalAnswerTimeMs();
  const averageTimeMs = activeQuestions.length ? totalTimeMs / activeQuestions.length : 0;
  const readinessGain = Math.round((score / activeQuestions.length) * 2);
  const skillPerformance = calculateSkillPerformance(state.answers);
  const attemptId = state.reviewMode ? "" : state.progress.activeSession?.attemptId || state.attemptId || createAttemptId();

  state.progress.totalXp += state.xp;
  state.progress.readiness = Math.max(state.progress.readiness || 0, readinessGain);
  state.readiness = state.progress.readiness;

  state.answers.forEach((answer) => {
    if (answer.isCorrect) {
      const skill = answer.skill || "vocabulary";
      if (!state.progress.skillXp[skill]) state.progress.skillXp[skill] = 0;
      state.progress.skillXp[skill] += xpPerCorrect;
    }
  });

  if (state.reviewMode) {
    const guessedAnswerIds = guessedAnswers.map((answer) => answer.questionId);
    state.progress.wrongQuestionIds = uniqueIds([
      ...state.progress.wrongQuestionIds.filter((questionId) => !correctAnswerIds.includes(questionId)),
      ...wrongAnswers.map((answer) => answer.questionId)
    ]);

    state.progress.guessedQuestionIds = uniqueIds([
      ...state.progress.guessedQuestionIds.filter((questionId) => !correctAnswerIds.includes(questionId) || guessedAnswerIds.includes(questionId)),
      ...guessedAnswerIds
    ]);
  } else {
    state.progress.wrongQuestionIds = uniqueIds([
      ...state.progress.wrongQuestionIds,
      ...wrongAnswers.map((answer) => answer.questionId)
    ]);

    state.progress.guessedQuestionIds = uniqueIds([
      ...state.progress.guessedQuestionIds,
      ...guessedAnswers.map((answer) => answer.questionId)
    ]);
  }

  if (!state.reviewMode && !state.progress.completedMissions.includes(missionId)) {
    state.progress.completedMissions.push(missionId);
  }

  const attemptSummary = {
    mission: state.reviewMode ? `${missionConfig.title} Review` : missionConfig.title,
    score,
    total: activeQuestions.length,
    xp: state.xp,
    wrongCount: wrongAnswers.length,
    guessedCount: guessedAnswers.length,
    totalTimeMs,
    averageTimeMs,
    skillPerformance,
    attemptId,
    completedAt: new Date().toISOString()
  };

  if (state.reviewMode) {
    state.progress.lastReviewAttempt = attemptSummary;
  } else {
    trackMissionCompletedOnce({
      score,
      totalQuestions: activeQuestions.length,
      durationSeconds: Math.round(totalTimeMs / 1000)
    });
    state.progress.lastMissionAttempt = attemptSummary;
    state.progress.lastAttempt = attemptSummary;
    persistChristmasMainAttempt(attemptId, state.answers);
    clearActiveSession();
  }

  saveProgress();
  state.screen = "complete";
  render();
}

function renderComplete() {
  const activeQuestions = getActiveQuestions();
  const completedChristmasAttempt = missionId === "christmas_challenge" && !state.reviewMode
    ? getValidAttempt(state.progress.lastMissionAttempt)
    : null;
  const score = completedChristmasAttempt ? completedChristmasAttempt.score : getScore();
  const totalQuestions = completedChristmasAttempt ? completedChristmasAttempt.total : activeQuestions.length;
  const wrongCount = completedChristmasAttempt ? completedChristmasAttempt.wrongCount : getWrongAnswers().length;
  const guessedCount = completedChristmasAttempt ? completedChristmasAttempt.guessedCount : getGuessedAnswers().length;
  const totalTimeMs = completedChristmasAttempt ? completedChristmasAttempt.totalTimeMs : getTotalAnswerTimeMs();
  const averageTimeMs = completedChristmasAttempt ? completedChristmasAttempt.averageTimeMs : (activeQuestions.length ? totalTimeMs / activeQuestions.length : 0);
  const completionXp = completedChristmasAttempt ? completedChristmasAttempt.xp : state.xp;
  const skillTiles = missionId === "christmas_challenge"
    ? []
    : getSkillPerformanceTiles(calculateSkillPerformance(state.answers), completeSkillPerformanceLabels);
  const reviewCount = getReviewQuestions().length;
  const nextMissionId = missionConfig.nextMissionId;
  const canStartNextMission = Boolean(nextMissionId && missionConfigs[nextMissionId] && isMissionVisibleOnHome(nextMissionId));
  const completionCopy = missionConfig.completionCopy || {};
  const completionEyebrow = state.reviewMode ? "複習完成" : (completionCopy.eyebrow || "任務完成");
  const completionTitle = state.reviewMode ? "複習完成" : (completionCopy.title || "任務完成");
  const completionIntro = state.reviewMode
    ? `你剛完成了一次加拿大${missionConfig.scenarioZh}情境的 TEF-style 法文練習。`
    : (completionCopy.intro || `你剛完成了一次加拿大${missionConfig.scenarioZh}情境的 TEF-style 法文練習。`);
  const nextStepText = reviewCount === 0
    ? (completionCopy.nextStep || `太好了！這次任務的待加強題目都已經複習完成。下一個任務：${missionConfig.nextMissionLabel}`)
    : "下一步：複習答錯與不確定的題目，強化你的 TEF 情境理解。";
  const showCompletionCtas = !isReviewEnvironment && missionId !== "banking" && missionConfig.showLegacyCompletionCtas !== false;
  const showNextMissionCta = !isReviewEnvironment && canStartNextMission;
  const canStartChristmasMiniReview = missionId === "christmas_challenge" && Boolean(missionConfig.miniReview) && hasChristmasBonusReviewRecord();

  app.innerHTML = `
    <section class="panel complete-card ${missionConfig.seasonal ? "christmas-complete-card" : ""}">
      <p class="eyebrow">${completionEyebrow}</p>
      <h2>${missionConfig.seasonal ? `<span class="festive-title-mark" aria-hidden="true">🎄</span> ${completionTitle}` : completionTitle}</h2>
      ${missionConfig.seasonal ? `<div class="christmas-gift-visual" aria-hidden="true"><span>🎄</span><span>🎁</span></div><p class="festive-signoff">A little Christmas gift from French Quest</p>` : ""}
      <p class="completion-intro">${completionIntro}</p>

      <div class="score-row">
        <div class="stat-card">
          <span class="stat-label">本次得分</span>
          <strong>${score} / ${totalQuestions}</strong>
        </div>
        <div class="stat-card">
          <span class="stat-label">獲得 XP</span>
          <strong>${completionXp}</strong>
        </div>
        <div class="stat-card">
          <span class="stat-label">答錯題目</span>
          <strong>${wrongCount}</strong>
        </div>
        <div class="stat-card">
          <span class="stat-label">不確定題目</span>
          <strong>${guessedCount}</strong>
        </div>
        <div class="stat-card">
          <span class="stat-label">總作答時間</span>
          <strong>${formatDuration(totalTimeMs)}</strong>
        </div>
        <div class="stat-card">
          <span class="stat-label">平均每題時間</span>
          <strong>${formatDuration(averageTimeMs)}</strong>
        </div>
      </div>

      ${skillTiles.length ? `<div class="report-grid">
        ${skillTiles.map((tile) => `
          <div class="report-tile">
            <span>${tile.label}</span>
            <strong>${tile.value}</strong>
          </div>
        `).join("")}
      </div>` : ""}

      <p class="next-step">${nextStepText}</p>

      ${canStartChristmasMiniReview ? `
        <div class="panel mini-review-card">
          <h3>🎁 聖誕加碼練習</h3>
          <p>根據你的答題結果，選擇你想加強的學習重點。</p>
          <p class="mini-review-meta">先做，找到不會的，再把它練會。</p>
          <button class="route-go" id="openChristmasMiniReview" type="button">開始聖誕加碼練習</button>
        </div>
      ` : ""}

      ${showCompletionCtas ? `
        <div class="panel info-panel early-access-card">
          <p class="eyebrow">搶先體驗</p>
          <h2>想解鎖更多生活情境任務嗎？</h2>
          <p>目前所有已發布任務均可免費練習。加入通知名單，在新的 TEF-style 任務推出時第一時間收到通知。</p>
          <p>你的 Email 只會用於 French Quest 的產品更新與新任務通知。</p>
          <div class="actions">
            <button class="primary-btn" data-action="waitlist" data-attempt-scope="last-mission">加入搶先體驗名單</button>
            <button class="secondary-btn" data-action="feedback" data-attempt-scope="last-mission">提供回饋</button>
          </div>
        </div>
      ` : ""}

      <div class="actions">
        ${reviewCount ? `<button class="primary-btn" id="completeReviewMission">複習 ${reviewCount} 題待加強</button>` : ""}
        ${showNextMissionCta ? `<button class="primary-btn" id="completeNextMission">開始 ${missionConfigs[nextMissionId].title} 任務</button>` : ""}
        <button class="secondary-btn" id="backToJourney">回到加拿大任務地圖</button>
      </div>
    </section>
  `;

  attachLaunchButtons();

  const completeReviewButton = document.getElementById("completeReviewMission");
  if (completeReviewButton) completeReviewButton.addEventListener("click", startReviewMode);

  const christmasMiniReviewButton = document.getElementById("openChristmasMiniReview");
  if (christmasMiniReviewButton) christmasMiniReviewButton.addEventListener("click", startChristmasBonusReview);

  const completeNextMissionButton = document.getElementById("completeNextMission");
  if (completeNextMissionButton) completeNextMissionButton.addEventListener("click", () => startOrOpenMission(nextMissionId, { randomizeQuestions: false, randomizeOptions: false, reviewMode: false }));

  document.getElementById("backToJourney").addEventListener("click", () => {
    state.screen = "home";
    state.activeQuestions = [];
    state.reviewMode = false;
    state.questionStartTime = null;
    state.missionStartTime = null;
    render();
  });
}

render();
loadMissionData();


