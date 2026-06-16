import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini SDK with named parameters & recommended user agent
const ai = process.env.GEMINI_API_KEY ? new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
}) : null;

// Simulated DB file path to preserve data across restarts
const DB_PATH = path.join(process.cwd(), "db_simulation.json");

interface User {
  userId: string;
  email: string;
  name: string;
  photoURL: string;
  role: "viewer" | "creator" | "admin";
  points: number;
  balanceUSD: number;
  referredBy?: string;
  referralCode: string;
  referralsCount: number;
  referralEarnings: number;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  twoFactorSecret?: string;
  antiBotScore: number;
}

interface Video {
  videoId: string;
  url: string;
  platform: "tiktok" | "youtube" | "instagram";
  title: string;
  thumbnail: string;
  creatorId: string;
  creatorName: string;
  targetCountry: string;
  budgetUSD: number;
  pointsPerView: number;
  requiredViews: number;
  currentViews: number;
  durationSeconds: number;
  isVertical: boolean;
  status: "active" | "paused" | "completed";
  likesCount: number;
  commentsCount: number;
}

interface ViewLog {
  viewId: string;
  videoId: string;
  viewerId: string;
  watchDuration: number;
  percentCompleted: number;
  country: string;
  ipAddress: string;
  vpnDetected: boolean;
  botDetected: boolean;
  aiScore: number;
  pointsAwarded: number;
  interacted: boolean;
  createdAt: string;
}

interface LikeLog {
  likeId: string;
  videoId: string;
  userId: string;
}

interface CommentLog {
  commentId: string;
  videoId: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

interface TransactionLog {
  txId: string;
  userId: string;
  type: "convert_points" | "referral_bonus" | "creator_reward" | "campaign_funding";
  amountUSD: number;
  points: number;
  status: "completed";
  createdAt: string;
}

interface DepositLog {
  depositId: string;
  userId: string;
  amountUSD: number;
  method: "visa" | "mastercard" | "usdt_trc20" | "usdt_bep20";
  details: string;
  status: "pending" | "completed" | "failed";
  createdAt: string;
}

interface WithdrawalLog {
  withdrawalId: string;
  userId: string;
  amountUSD: number;
  method: "usdt" | "visa";
  address: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
}

interface CountryRate {
  country: string;
  code: string;
  points: number;
}

interface DatabaseSchema {
  users: Record<string, User>;
  videos: Record<string, Video>;
  views: ViewLog[];
  likes: LikeLog[];
  comments: CommentLog[];
  transactions: TransactionLog[];
  deposits: DepositLog[];
  withdrawals: WithdrawalLog[];
  countryRates: Record<string, CountryRate>;
}

// Initial default seed database
const defaultDB: DatabaseSchema = {
  users: {
    "user_admin": {
      userId: "user_admin",
      email: "admin@creatorboost.ai",
      name: "حبيب المشرف (Admin)",
      photoURL: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&h=150",
      role: "admin",
      points: 450,
      balanceUSD: 125.50,
      referralCode: "BOOST_ADMIN",
      referralsCount: 14,
      referralEarnings: 28.00,
      emailVerified: true,
      twoFactorEnabled: true,
      antiBotScore: 98
    },
    "user_creator": {
      userId: "user_creator",
      email: "creator@creatorboost.ai",
      name: "أحمد صانع المحتوى",
      photoURL: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&h=150",
      role: "creator",
      points: 1520,
      balanceUSD: 450.00,
      referralCode: "AHMED_CREATOR",
      referralsCount: 4,
      referralEarnings: 4.50,
      emailVerified: true,
      twoFactorEnabled: false,
      antiBotScore: 100
    },
    "user_viewer": {
      userId: "user_viewer",
      email: "viewer@creatorboost.ai",
      name: "سارة المشاهد الذكي",
      photoURL: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&h=150",
      role: "viewer",
      points: 820,
      balanceUSD: 8.20,
      referredBy: "user_creator",
      referralCode: "SARA_BOOST",
      referralsCount: 0,
      referralEarnings: 0.00,
      emailVerified: true,
      twoFactorEnabled: false,
      antiBotScore: 95
    }
  },
  videos: {
    "vid_1": {
      videoId: "vid_1",
      url: "https://assets.mixkit.co/videos/preview/mixkit-girl-in-neon-sign-light-watching-her-phone-32400-large.mp4",
      platform: "tiktok",
      title: "أسرار زيادة المتابعين الحقيقيين في تيك توك 🚀🔥 | نصائح خرافية",
      thumbnail: "https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&w=400&h=250",
      creatorId: "user_creator",
      creatorName: "أحمد صانع المحتوى",
      targetCountry: "Saudi Arabia",
      budgetUSD: 100.00,
      pointsPerView: 4,
      requiredViews: 2500,
      currentViews: 1420,
      durationSeconds: 15,
      isVertical: true,
      status: "active",
      likesCount: 384,
      commentsCount: 92
    },
    "vid_2": {
      videoId: "vid_2",
      url: "https://assets.mixkit.co/videos/preview/mixkit-young-woman-with-vr-goggles-playing-cyber-world-39904-large.mp4",
      platform: "youtube",
      title: "مستقبل الميتافيرس والذكاء الاصطناعي في 2026 🕶️🤖",
      thumbnail: "https://images.unsplash.com/photo-1535378917042-10a22c95931a?auto=format&fit=crop&w=400&h=250",
      creatorId: "user_creator",
      creatorName: "أحمد صانع المحتوى",
      targetCountry: "United States",
      budgetUSD: 150.00,
      pointsPerView: 5,
      requiredViews: 3000,
      currentViews: 980,
      durationSeconds: 12,
      isVertical: true,
      status: "active",
      likesCount: 204,
      commentsCount: 45
    },
    "vid_3": {
      videoId: "vid_3",
      url: "https://assets.mixkit.co/videos/preview/mixkit-vertical-shot-of-the-city-at-night-with-dense-traffic-44754-large.mp4",
      platform: "instagram",
      title: "جولة ليلية ساحرة في عاصمة التكنولوجيا والجمال 🌌📱",
      thumbnail: "https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=400&h=250",
      creatorId: "user_creator",
      creatorName: "أحمد صانع المحتوى",
      targetCountry: "United Arab Emirates",
      budgetUSD: 80.00,
      pointsPerView: 4,
      requiredViews: 2000,
      currentViews: 650,
      durationSeconds: 18,
      isVertical: true,
      status: "active",
      likesCount: 128,
      commentsCount: 52
    }
  },
  views: [
    {
      viewId: "view_s1",
      videoId: "vid_1",
      viewerId: "user_viewer",
      watchDuration: 15,
      percentCompleted: 100,
      country: "Saudi Arabia",
      ipAddress: "192.168.1.100",
      vpnDetected: false,
      botDetected: false,
      aiScore: 98,
      pointsAwarded: 4,
      interacted: true,
      createdAt: new Date().toISOString()
    }
  ],
  likes: [
    { likeId: "like_1", videoId: "vid_1", userId: "user_viewer" }
  ],
  comments: [
    {
      commentId: "comm_1",
      videoId: "vid_1",
      userId: "user_viewer",
      userName: "سارة المشاهد الذكي",
      text: "رائع جداً! جربت الاستراتيجية وساعدت حسابي كثيراً 👍💯",
      createdAt: new Date().toISOString()
    }
  ],
  transactions: [
    {
      txId: "tx_1",
      userId: "user_viewer",
      type: "convert_points",
      amountUSD: 5.0,
      points: 500,
      status: "completed",
      createdAt: new Date().toISOString()
    }
  ],
  deposits: [
    {
      depositId: "dep_1",
      userId: "user_creator",
      amountUSD: 500.00,
      method: "usdt_trc20",
      details: "TxHash: 8aefbc70...f8a2ec",
      status: "completed",
      createdAt: new Date().toISOString()
    }
  ],
  withdrawals: [
    {
      withdrawalId: "with_1",
      userId: "user_viewer",
      amountUSD: 15.00,
      method: "usdt",
      address: "TYz7QW8...dfS39sB",
      status: "approved",
      createdAt: new Date().toISOString()
    }
  ],
  countryRates: {
    "US": { country: "الولايات المتحدة", code: "US", points: 5 },
    "SA": { country: "المملكة العربية السعودية", code: "SA", points: 4 },
    "AE": { country: "الإمارات العربية المتحدة", code: "AE", points: 4 },
    "FR": { country: "فرنسا", code: "FR", points: 3 },
    "DZ": { country: "الجزائر", code: "DZ", points: 1 },
    "EG": { country: "مصر", code: "EG", points: 2 },
    "MA": { country: "المغرب", code: "MA", points: 2 }
  }
};

// Ensure database is initialized properly and saved persist
function initDB(): DatabaseSchema {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(defaultDB, null, 2), "utf8");
    return defaultDB;
  }
  try {
    const data = fs.readFileSync(DB_PATH, "utf8");
    const parsed = JSON.parse(data);
    // Merge structure checks to keep fallback
    return { ...defaultDB, ...parsed };
  } catch (err) {
    console.error("Error reading database simulation, resetting:", err);
    fs.writeFileSync(DB_PATH, JSON.stringify(defaultDB, null, 2), "utf8");
    return defaultDB;
  }
}

// Global active in-memory database reference updated automatically on write
let dbInstance = initDB();

function saveDB() {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(dbInstance, null, 2), "utf8");
  } catch (error) {
    console.error("Failed to commit db transaction simulation:", error);
  }
}

// API Routes
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", persistence: fs.existsSync(DB_PATH), geminiActivated: !!ai });
});

// --- Auth Simulation ---
app.post("/api/auth/login", (req, res) => {
  const { userId, email } = req.body;
  if (userId) {
    if (!dbInstance.users[userId]) {
      return res.status(404).json({ error: "المستخدم غير موجود. يرجى اختيار سارة أو أحمد أو حبيب." });
    }
    return res.json(dbInstance.users[userId]);
  }
  
  if (email) {
    const user = Object.values(dbInstance.users).find(u => u.email.toLowerCase() === email.toLowerCase());
    if (!user) {
      return res.status(404).json({ error: "البريد الإلكتروني غير مسجل بعد. المرجو إنشاء حساب جديد." });
    }
    return res.json(user);
  }

  return res.status(400).json({ error: "الرجاء توفير معرّف المستخدم أو البريد الإلكتروني." });
});

app.post("/api/auth/register", (req, res) => {
  const { email, name, role, referralCode } = req.body;
  
  if (!email || !name || !role) {
    return res.status(400).json({ error: "البريد الإلكتروني، الاسم، ونوع الحساب مطلوبة." });
  }

  const existingUser = Object.values(dbInstance.users).find(u => u.email.toLowerCase() === email.toLowerCase());
  if (existingUser) {
    return res.status(400).json({ error: "البريد الإلكتروني مسجل بالفعل!" });
  }

  const cleanEmail = email.trim();
  const cleanName = name.trim();
  const userId = "user_" + Date.now().toString(36) + Math.random().toString(36).substring(2, 7);
  const formattedCode = cleanName.substring(0, 4).toUpperCase().replace(/\s/g, "B") + "_" + Math.random().toString(36).substring(2, 6).toUpperCase();

  const photoURL = role === "creator"
    ? "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&h=150"
    : "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&h=150";

  let inviterId: string | undefined = undefined;
  if (referralCode) {
    const inviter = Object.values(dbInstance.users).find(u => u.referralCode.toLowerCase() === referralCode.trim().toLowerCase());
    if (inviter) {
      inviterId = inviter.userId;
      inviter.referralsCount += 1;
    }
  }

  const newUser: User = {
    userId,
    email: cleanEmail,
    name: cleanName,
    photoURL,
    role: role === "creator" ? "creator" : "viewer",
    points: 10, // 10 points welcome bonus!
    balanceUSD: 0.10, // $0.10 welcome bonus
    referredBy: inviterId,
    referralCode: formattedCode,
    referralsCount: 0,
    referralEarnings: 0,
    emailVerified: false,
    twoFactorEnabled: false,
    antiBotScore: 100
  };

  dbInstance.users[userId] = newUser;
  saveDB();

  res.status(201).json(newUser);
});

app.post("/api/auth/verify2fa", (req, res) => {
  const { userId, code } = req.body;
  const user = dbInstance.users[userId];
  if (!user) return res.status(404).json({ error: "المستخدم غير موجود" });
  if (code === "123456" || code === "1234") {
    // Correct simulation
    res.json({ verified: true, message: "تمت مصادقة الخطوتين بنجاح" });
  } else {
    res.status(400).json({ error: "رمز المصادقة غير صحيح (أدخل 123456 للتجربة)" });
  }
});

app.get("/api/users/:userId", (req, res) => {
  const user = dbInstance.users[req.params.userId];
  if (!user) return res.status(404).json({ error: "مستخدم غير موجود" });
  res.json(user);
});

// Update profile / security settings
app.patch("/api/users/:userId", (req, res) => {
  const { userId } = req.params;
  if (!dbInstance.users[userId]) return res.status(404).json({ error: "المستخدم غير موجود" });
  dbInstance.users[userId] = { ...dbInstance.users[userId], ...req.body };
  saveDB();
  res.json(dbInstance.users[userId]);
});

// Get global country rates
app.get("/api/country-rates", (req, res) => {
  res.json(Object.values(dbInstance.countryRates));
});

// Admin update country rates
app.post("/api/admin/rates", (req, res) => {
  const { code, points, country } = req.body;
  if (!code || points === undefined) return res.status(400).json({ error: "بيانات ناقصة" });
  dbInstance.countryRates[code] = {
    country: country || dbInstance.countryRates[code]?.country || code,
    code,
    points: Number(points)
  };
  saveDB();
  res.json({ success: true, rates: Object.values(dbInstance.countryRates) });
});

// --- Videos campaigns ---
app.get("/api/videos", (req, res) => {
  res.json(Object.values(dbInstance.videos).filter(v => v.status === "active" || v.status === "paused"));
});

app.post("/api/videos", (req, res) => {
  const { url, platform, title, targetCountry, budgetUSD, requiredViews, creatorId, durationSeconds } = req.body;
  if (!url || !platform || !title || !targetCountry || !budgetUSD || !requiredViews || !creatorId) {
    return res.status(400).json({ error: "جميع الحقول مطلوبة لإطلاق الحملة" });
  }

  const creator = dbInstance.users[creatorId];
  if (!creator) return res.status(404).json({ error: "الحساب المانح غير موجود" });
  if (creator.balanceUSD < Number(budgetUSD)) {
    return res.status(400).json({ error: "رصيدك غير كافي لتمويل هذه الحملة. يرجى إيداع أموال أولاً." });
  }

  // Deduct creator balance
  creator.balanceUSD -= Number(budgetUSD);

  const videoId = "vid_" + Date.now();
  const rateObj = Object.values(dbInstance.countryRates).find(c => c.country === targetCountry || c.code === targetCountry);
  const countryPoints = rateObj ? rateObj.points : 2;

  const newVid: Video = {
    videoId,
    url,
    platform,
    title,
    thumbnail: platform === "youtube" 
      ? "https://images.unsplash.com/photo-1527689368864-3a821dbccc34?auto=format&fit=crop&w=400&h=250"
      : "https://images.unsplash.com/photo-1611162617213-7d7a39e9b1d7?auto=format&fit=crop&w=400&h=250",
    creatorId,
    creatorName: creator.name,
    targetCountry,
    budgetUSD: Number(budgetUSD),
    pointsPerView: countryPoints,
    requiredViews: Number(requiredViews),
    currentViews: 0,
    durationSeconds: Number(durationSeconds) || 15,
    isVertical: true,
    status: "active",
    likesCount: 0,
    commentsCount: 0
  };

  dbInstance.videos[videoId] = newVid;
  
  // Register Campaign funding transaction
  const tx: TransactionLog = {
    txId: "tx_" + Date.now(),
    userId: creatorId,
    type: "campaign_funding",
    amountUSD: -Number(budgetUSD),
    points: 0,
    status: "completed",
    createdAt: new Date().toISOString()
  };
  dbInstance.transactions.push(tx);

  saveDB();
  res.json({ success: true, video: newVid, user: creator });
});

// Social interactions : likes
app.post("/api/videos/:videoId/like", (req, res) => {
  const { videoId } = req.params;
  const { userId } = req.body;
  if (!dbInstance.videos[videoId]) return res.status(404).json({ error: "الفيديو غير موجود" });

  const existingLike = dbInstance.likes.find(l => l.videoId === videoId && l.userId === userId);
  if (existingLike) {
    dbInstance.likes = dbInstance.likes.filter(l => !(l.videoId === videoId && l.userId === userId));
    dbInstance.videos[videoId].likesCount = Math.max(0, dbInstance.videos[videoId].likesCount - 1);
  } else {
    dbInstance.likes.push({ likeId: "like_" + Date.now(), videoId, userId });
    dbInstance.videos[videoId].likesCount += 1;
  }
  saveDB();
  res.json({ liked: !existingLike, count: dbInstance.videos[videoId].likesCount });
});

// Social interactions : comments
app.post("/api/videos/:videoId/comment", (req, res) => {
  const { videoId } = req.params;
  const { userId, text } = req.body;
  const user = dbInstance.users[userId];
  if (!dbInstance.videos[videoId] || !user) return res.status(404).json({ error: "الفيديو أو المستخدم غير موجود" });

  const customComm: CommentLog = {
    commentId: "comm_" + Date.now(),
    videoId,
    userId,
    userName: user.name,
    text,
    createdAt: new Date().toISOString()
  };

  dbInstance.comments.push(customComm);
  dbInstance.videos[videoId].commentsCount += 1;
  saveDB();
  res.json({ success: true, comment: customComm, count: dbInstance.videos[videoId].commentsCount });
});

app.get("/api/videos/:videoId/comments", (req, res) => {
  const list = dbInstance.comments.filter(c => c.videoId === req.params.videoId);
  res.json(list);
});

// --- AI Score and Fraud Detection Watch Evaluator ---
app.post("/api/views/evaluate", async (req, res) => {
  const {
    videoId,
    viewerId,
    watchDuration,
    percentCompleted,
    countryCode,
    isVpn,
    tabFocusLost,
    rapidSeeking,
    touchEvents,
    commentsWritten
  } = req.body;

  if (!videoId || !viewerId) {
    return res.status(400).json({ error: "الرجاء توفير بيانات المشاهدة كاملة" });
  }

  const video = dbInstance.videos[videoId];
  const viewer = dbInstance.users[viewerId];
  if (!video || !viewer) {
    return res.status(404).json({ error: "صاحب الفيديو أو المشاهد غير معروف" });
  }

  // Ensure user didn't already watch it to prevent double-claiming within 24h
  const checked = dbInstance.views.find(v => v.videoId === videoId && v.viewerId === viewerId);
  if (checked) {
    return res.status(400).json({ 
      error: "لقد حصلت بالفعل على نقاط مشاهدة هذا الفيديو من قبل! يرجى مشاهدة فيديوهات أخرى لتجميع المزيد." 
    });
  }

  // Dynamic Country rates lookup
  let countryObj = dbInstance.countryRates[countryCode || "SA"];
  if (!countryObj) {
    countryObj = { country: "دولي", code: countryCode || "SA", points: 2 };
  }

  const basePoints = countryObj.points;

  // Real or Fallback AI Evaluation using Gemini API
  let aiScore = 100;
  let botDetected = false;
  let cheatReason = "سلوك بشري طبيعي 100%. جودة مشاهدة ممتازة.";
  let pointsAwarded = basePoints;

  // Prepare fallback heuristic engine
  if (isVpn) {
    aiScore -= 45;
    cheatReason = "تم الكشف عن شبكة VPN أو ملقم بروكسي نشط!";
  }
  if (tabFocusLost) {
    aiScore -= 20;
  }
  if (rapidSeeking) {
    aiScore -= 30;
  }
  if (percentCompleted < 30) {
    aiScore -= 25;
  }

  // Apply touch interactions multiplier
  const activeTouch = touchEvents !== undefined ? touchEvents : 2;
  if (activeTouch === 0) {
    aiScore -= 15;
  }

  // Calculate final points based on AI Score
  if (aiScore < 50) {
    pointsAwarded = 0;
    botDetected = true;
    if (isVpn) {
      cheatReason = "احتيال: VPN مدمج مع تخطي سريع للفيديو.";
    } else {
      cheatReason = "سلوك غير اعتيادي يشبه برامج البوت والتصفح الآلي.";
    }
  } else {
    // Normal calculation
    const compScore = Math.max(0.2, (percentCompleted || 100) / 100);
    pointsAwarded = Math.round(basePoints * compScore * (aiScore / 100));
    // minimum 1 point for watching if successful
    if (pointsAwarded < 1 && aiScore >= 50) pointsAwarded = 1;
  }

  // --- Real server-side Gemini API invocation ---
  if (ai) {
    try {
      const prompt = `
        You are CreatorBoost AI Fraud Control Bot detector.
        Analyze this watch telemetry session parameters and judge whether it is a real organic human or a fraudulent BOT/Cheat.
        
        Session Parameters:
        - Country of Viewer: ${countryObj.country} (Code: ${countryCode})
        - Watch Duration: ${watchDuration} seconds (Video total duration: ${video.durationSeconds}s)
        - Percent Completed: ${percentCompleted}%
        - Is using VPN/Proxy: ${isVpn ? "YES" : "NO"}
        - Lost Tab Focus (Window blurred): ${tabFocusLost ? "YES" : "NO"}
        - Rapid Seekings (Skipping aggressively): ${rapidSeeking ? "YES" : "NO"}
        - Screen Touch/Click Interactions during watch: ${activeTouch} interactions
        - Written Related Content Content Comments: ${commentsWritten ? "YES" : "NO"}
        
        Respond with raw JSON only (do not include markdown block markers):
        {
          "aiScore": <number between 0 and 100>,
          "botDetected": <true or false>,
          "confidence": <number 0.0 to 1.0>,
          "analysisAr": "<clear, concise, helpful summary in Arabic explaining your logic, VPN detection, and watch quality evaluation>"
        }
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json"
        }
      });

      if (response && response.text) {
        const resultJSON = JSON.parse(response.text.trim());
        aiScore = resultJSON.aiScore || aiScore;
        botDetected = resultJSON.botDetected || botDetected;
        cheatReason = resultJSON.analysisAr || cheatReason;
        
        if (botDetected || aiScore < 50) {
          pointsAwarded = 0;
        } else {
          const compScore = Math.max(0.2, (percentCompleted || 100) / 100);
          pointsAwarded = Math.round(basePoints * compScore * (aiScore / 100));
          if (pointsAwarded < 1) pointsAwarded = 1;
        }
      }
    } catch (apiError) {
      console.warn("Gemini API call failed, using fallback heuristic rules:", apiError);
    }
  }

  // Save View Log
  const viewId = "view_" + Date.now();
  const logEntry: ViewLog = {
    viewId,
    videoId,
    viewerId,
    watchDuration: Number(watchDuration),
    percentCompleted: Number(percentCompleted),
    country: countryObj.country,
    ipAddress: isVpn ? "45.132.1.84 (Proxy IP)" : "196.223.112.50",
    vpnDetected: isVpn,
    botDetected,
    aiScore,
    pointsAwarded,
    interacted: activeTouch > 0,
    createdAt: new Date().toISOString()
  };

  dbInstance.views.push(logEntry);

  // Update Users Points / Increment campaign counter if allowed
  if (pointsAwarded > 0 && !botDetected) {
    viewer.points += pointsAwarded;
    viewer.balanceUSD = Number(((viewer.points * 0.01) + (viewer.referralEarnings)).toFixed(2)); // $0.01 per point
    viewer.antiBotScore = Math.round((viewer.antiBotScore * 9 + aiScore) / 10); // rolling average
    video.currentViews += 1;
    if (video.currentViews >= video.requiredViews) {
      video.status = "completed";
    }

    // Add 10% lifetime commission to the referrer user if they exist
    if (viewer.referredBy && dbInstance.users[viewer.referredBy]) {
      const referrer = dbInstance.users[viewer.referredBy];
      const commission = Number((pointsAwarded * 0.01 * 0.1).toFixed(4)); // 10% commission
      referrer.referralEarnings = Number((referrer.referralEarnings + commission).toFixed(4));
      referrer.balanceUSD = Number((referrer.balanceUSD + commission).toFixed(2));
      
      // Register Referral bonus log
      dbInstance.transactions.push({
        txId: "ref_" + Date.now(),
        userId: referrer.userId,
        type: "referral_bonus",
        amountUSD: commission,
        points: 0,
        status: "completed",
        createdAt: new Date().toISOString()
      });

      // Update Referral object
      const refObj = dbInstance.views.find(v => v.viewerId === viewer.userId); // simple placeholder
    }
  }

  saveDB();

  res.json({
    success: true,
    viewId,
    aiScore,
    botDetected,
    pointsAwarded,
    reasonArabic: cheatReason,
    antiBotGroup: viewer.antiBotScore,
    updatedPoints: viewer.points,
    updatedBalance: viewer.balanceUSD
  });
});

// --- Wallet & Transactions ---
app.post("/api/wallet/convert", (req, res) => {
  const { userId, pointsToConvert } = req.body;
  const user = dbInstance.users[userId];
  if (!user) return res.status(404).json({ error: "المستخدم غير موجود" });

  const pts = Number(pointsToConvert);
  if (!pts || pts <= 0) return res.status(400).json({ error: "يرجى تحديد نقاط صحيحة" });
  if (user.points < pts) return res.status(400).json({ error: "رصيد نقاطك غير كافٍ للتحويل" });

  const earnedUSD = Number((pts * 0.01).toFixed(2)); // 100 points = $1
  user.points -= pts;
  user.balanceUSD = Number((user.balanceUSD + earnedUSD).toFixed(2));

  // Register Transaction Log
  const tx: TransactionLog = {
    txId: "tx_" + Date.now(),
    userId,
    type: "convert_points",
    points: pts,
    amountUSD: earnedUSD,
    status: "completed",
    createdAt: new Date().toISOString()
  };

  dbInstance.transactions.push(tx);
  saveDB();

  res.json({ success: true, pointsLeft: user.points, balanceUSD: user.balanceUSD, transaction: tx });
});

// Deposit campaign funds
app.post("/api/wallet/deposit", (req, res) => {
  const { userId, amountUSD, method, details } = req.body;
  const user = dbInstance.users[userId];
  if (!user) return res.status(404).json({ error: "المستخدم غير موجود" });

  const amount = Number(amountUSD);
  if (!amount || amount <= 0) return res.status(400).json({ error: "الرجاء تحديد مبلغ صحيح للإيداع" });

  const depositId = "dep_" + Date.now();
  const depEntry: DepositLog = {
    depositId,
    userId,
    amountUSD: amount,
    method,
    details: details || "إيداع عبر التطبيق",
    status: method.includes("usdt") ? "pending" : "completed", // USDT needs admin approval, card is auto
    createdAt: new Date().toISOString()
  };

  dbInstance.deposits.push(depEntry);

  if (depEntry.status === "completed") {
    user.balanceUSD = Number((user.balanceUSD + amount).toFixed(2));
  }

  saveDB();
  res.json({ success: true, deposit: depEntry, updatedBalance: user.balanceUSD });
});

// Withdraw earnings
app.post("/api/wallet/withdraw", (req, res) => {
  const { userId, amountUSD, method, address } = req.body;
  const user = dbInstance.users[userId];
  if (!user) return res.status(404).json({ error: "المستخدم غير موجود" });

  const amount = Number(amountUSD);
  if (!amount || amount <= 0) return res.status(400).json({ error: "الرجاء كفالة مبلغ صحيح للسحب" });
  if (amount < 10) return res.status(400).json({ error: "الحد الأدنى للسحب هو 10 دولارات" });
  if (user.balanceUSD < amount) return res.status(400).json({ error: "رصيدك غير كافي للسحب" });

  // Deduct user balance immediately
  user.balanceUSD = Number((user.balanceUSD - amount).toFixed(2));

  const withdrawalId = "with_" + Date.now();
  const withEntry: WithdrawalLog = {
    withdrawalId,
    userId,
    amountUSD: amount,
    method,
    address: address || "Visa Card No.",
    status: "pending",
    createdAt: new Date().toISOString()
  };

  dbInstance.withdrawals.push(withEntry);
  saveDB();

  res.json({ success: true, withdrawal: withEntry, updatedBalance: user.balanceUSD });
});

// Get admin stats, ledgers, and configurations
app.get("/api/admin/metrics", (req, res) => {
  const usersCount = Object.keys(dbInstance.users).length;
  const videosCount = Object.keys(dbInstance.videos).length;
  const viewsCount = dbInstance.views.length;
  const totalEarnedUSD = dbInstance.views.reduce((s, v) => s + (v.pointsAwarded * 0.01), 0);
  const totalDeposited = dbInstance.deposits.filter(d => d.status === "completed").reduce((s, d) => s + d.amountUSD, 0);
  const pendingWithdrawalsCount = dbInstance.withdrawals.filter(w => w.status === "pending").length;

  res.json({
    metrics: {
      usersCount,
      videosCount,
      viewsCount,
      totalEarnedUSD: Number(totalEarnedUSD.toFixed(2)),
      totalDeposited,
      pendingWithdrawalsCount
    },
    users: Object.values(dbInstance.users),
    videos: Object.values(dbInstance.videos),
    views: dbInstance.views.slice(-100), // last 100 views logs
    deposits: dbInstance.deposits,
    withdrawals: dbInstance.withdrawals,
    transactions: dbInstance.transactions
  });
});

// Admin approves deposits/withdrawals
app.post("/api/admin/action", (req, res) => {
  const { actionType, id, decision } = req.body; // actionType: withdrawal | deposit, decision: approved/completed or rejected/failed

  if (actionType === "withdrawal") {
    const withW = dbInstance.withdrawals.find(w => w.withdrawalId === id);
    if (!withW) return res.status(404).json({ error: "طلب السحب غير موجود" });
    withW.status = decision; // approved, rejected
    
    // If rejected, restore funds to the user balance
    if (decision === "rejected") {
      const u = dbInstance.users[withW.userId];
      if (u) {
        u.balanceUSD = Number((u.balanceUSD + withW.amountUSD).toFixed(2));
      }
    }
  } else if (actionType === "deposit") {
    const dep = dbInstance.deposits.find(d => d.depositId === id);
    if (!dep) return res.status(404).json({ error: "الإيداع غير موجود" });
    dep.status = decision; // completed, failed
    
    if (decision === "completed") {
      const u = dbInstance.users[dep.userId];
      if (u) {
        u.balanceUSD = Number((u.balanceUSD + dep.amountUSD).toFixed(2));
      }
    }
  }

  saveDB();
  res.json({ success: true, db: dbInstance });
});

// Referral simulation setup
app.post("/api/referral/claim", (req, res) => {
  const { inviterCode, referralEmail } = req.body;
  if (!inviterCode || !referralEmail) return res.status(400).json({ error: "البيانات غير مكتملة" });

  const inviter = Object.values(dbInstance.users).find(u => u.referralCode.toLowerCase() === inviterCode.toLowerCase());
  if (!inviter) return res.status(404).json({ error: "كود الإحالة المدخل غير صحيح!" });

  // Record referral relationship
  // In a simulated way we can generate a new user or map Sarah referred state
  const referredUser = Object.values(dbInstance.users).find(u => u.email.toLowerCase() === referralEmail.toLowerCase());
  if (referredUser) {
    if (referredUser.referredBy) return res.status(400).json({ error: "هذا المستخدم مسجل بالفعل تحت إحالة أخرى." });
    referredUser.referredBy = inviter.userId;
    inviter.referralsCount += 1;
    saveDB();
    res.json({ success: true, message: `تم تفعيل إحالة المستخدم بنجاح! سيحصل ${inviter.name} على عمولة 10% مدى الحياة من نقود المشاهدات الخاصة بك.` });
  } else {
    res.json({ success: true, message: "ملاحظة: كود الإحالة صحيح وجاري تطبيقه في جلسة التسجيل الحالية للمستخدم الجديد." });
  }
});

// Serve compiled build in production or launch Vite middleware in development
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CreatorBoost AI server running on http://localhost:${PORT}`);
  });
}

startServer();
