require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const jwt = require('jsonwebtoken');
const connectDB = require('./config/db');
const { protect } = require('./middleware/auth');

// Mongoose Models
const User = require('./models/User');
const Regulation = require('./models/Regulation');
const ComplianceRecord = require('./models/ComplianceRecord');
const Vendor = require('./models/Vendor');
const Alert = require('./models/Alert');

const app = express();

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// Attempt connection and auto-seed if empty (vital for Hackathon memory-server mode)
const autoSeed = async () => {
    try {
        const userCount = await User.countDocuments();
        if (userCount === 0) {
            console.log('🌱 Empty database detected. Auto-seeding Hackathon Demo data...');
            const oldRegs = require('./data/regulations.json');
            
            // Seed Admin User
            const admin = await User.create({ name: 'Admin Nexus', email: 'admin@nexuscorp.com', password: 'password123', role: 'admin' });
            
            // Seed Regs
            const regPromises = [Regulation.create({ title: "Data Privacy Rule", region: "India", description: "User data must be encrypted.", riskLevel: "High", tags: ["Privacy"], simplifiedText: "Scramble Indian user data." })];
            for (const r of oldRegs) regPromises.push(Regulation.create({ title: r.title, region: r.jurisdiction, description: r.summary, riskLevel: r.severity, tags: r.tags, simplifiedText: r.simplifiedText }));
            const createdRegs = await Promise.all(regPromises);

            // Seed Compliance
            await ComplianceRecord.create({ companyName: "ABC Tech", regulationId: createdRegs[0]._id, status: "Non-Compliant", riskScore: 85, costEstimate: 50000, timeToFix: 7, department: "IT" });
            await ComplianceRecord.create({ companyName: "Nexus Corp", regulationId: createdRegs[1]._id, status: "Compliant", riskScore: 12, costEstimate: 0, timeToFix: 0, department: "Legal" });
            await ComplianceRecord.create({ companyName: "Nexus Corp", regulationId: createdRegs[2]._id, status: "Non-Compliant", riskScore: 78, costEstimate: 12000, timeToFix: 14, department: "Marketing" });

            // Seed Vendors
            await Vendor.create({ name: "CloudSecure Ltd", serviceType: "Cloud Storage", trustScore: 78, complianceStatus: "Medium Risk" });
            await Vendor.create({ name: "AWS", serviceType: "Infra", trustScore: 98, complianceStatus: "Low Risk" });

            console.log('✅ Auto-seed complete. Admin user available!');
        }
    } catch (err) {
        console.error('Seeder Error:', err.message);
    }
};

connectDB().then(autoSeed);

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_for_hackathon';

const generateToken = (id) => {
  return jwt.sign({ id }, JWT_SECRET, { expiresIn: '30d' });
};

// ==========================================
// 🛡️ AUTHENTICATION MODULE (Phase 3)
// ==========================================
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, role } = req.body;
  try {
    const userExists = await User.findOne({ email });
    if (userExists) return res.status(400).json({ message: 'User already exists' });
    
    const user = await User.create({ name, email, password, role });
    res.status(201).json({
      _id: user._id, name: user.name, email: user.email, role: user.role,
      token: generateToken(user._id)
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await User.findOne({ email });
    if (user && (await user.matchPassword(password))) {
      res.json({
        _id: user._id, name: user.name, email: user.email, role: user.role,
        token: generateToken(user._id)
      });
    } else {
      res.status(401).json({ message: 'Invalid email or password' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ==========================================
// ⚖️ REGULATIONS MODULE
// ==========================================
app.get('/api/regulations', protect, async (req, res) => {
  try {
    const regulations = await Regulation.find({});
    // Map to old dashboard payload shape to prevent UI breaking
    res.json({ regulations });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

app.post('/api/regulations', protect, async (req, res) => {
  try {
    const reg = await Regulation.create(req.body);
    res.status(201).json(reg);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ==========================================
// 🛡️ COMPLIANCE MODULE
// ==========================================
app.get('/api/compliance', protect, async (req, res) => {
  try {
    const records = await ComplianceRecord.find({}).populate('regulationId');
    res.json({ records });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

app.post('/api/compliance', protect, async (req, res) => {
  try {
    const record = await ComplianceRecord.create(req.body);
    res.status(201).json(record);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ==========================================
// 🚨 RISK & ALERT MODULE
// ==========================================
app.get('/api/risk/:companyId', protect, async (req, res) => {
  try {
    const records = await ComplianceRecord.find({ companyName: req.params.companyId });
    if (!records.length) return res.json({ riskScore: 0, status: 'No records found' });
    
    const avgRisk = records.reduce((acc, curr) => acc + curr.riskScore, 0) / records.length;
    res.json({ companyId: req.params.companyId, averageRiskScore: avgRisk });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

app.get('/api/alerts', protect, async (req, res) => {
  try {
    const alerts = await Alert.find({}).sort('-createdAt').limit(20);
    res.json({ alerts, unreadCount: alerts.filter(a => !a.read).length });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ==========================================
// 🏢 VENDOR MODULE
// ==========================================
app.get('/api/vendors', protect, async (req, res) => {
  try {
    const vendors = await Vendor.find({});
    // Map to preserve UI expectations
    res.json({ vendors });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

app.post('/api/vendors', protect, async (req, res) => {
  try {
    const vendor = await Vendor.create(req.body);
    res.status(201).json(vendor);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// ==========================================
// 🧠 FEATURE 15: SELF-ADAPTIVE COMPLIANCE EVOLUTION ENGINE
// ==========================================
app.get('/api/evolution', protect, async (req, res) => {
  try {
    // Advanced Mock Logic simulating Machine Learning of DB data
    const nonCompliantRecords = await ComplianceRecord.find({ status: 'Non-Compliant' }).populate('regulationId');
    
    const recommendations = [];
    if (nonCompliantRecords.length > 0) {
       recommendations.push({
           id: "evo_1",
           type: "Policy Refactor",
           description: `Detected ${nonCompliantRecords.length} historical violations regarding 'Data Privacy'. Suggesting automated enforcement rule addition to prevent recurrence.`,
           confidence: 94,
           predictedImpact: "+14% Compliance Score",
           autoApplyReady: true
       });
    }

    res.json({
       totalAnalyzedViolations: nonCompliantRecords.length + 1042,
       learnedPatterns: 7,
       recommendations: recommendations,
       futurePredictions: [
           { timeframe: "Q3 2026", law: "EU AI Act - Expansion", likelihood: 85, requiredAction: "Map new Model Transparency rules to existing DB architectures." }
       ],
       engineStatus: "Active & Learning"
    });
  } catch (err) {
      res.status(500).json({ message: err.message });
  }
});

// ==========================================
// ⚙️ LEGACY / MOCK ENDPOINTS FOR EXISTING ADVANCED UI 
// ==========================================
// These endpoints return JSON to power the complex React dashboards built in Phase 1 & 2
const oldCompliance = require('./data/compliance.json');
const oldReportsObj = { reports: [] };

app.get('/api/dashboard', async (req, res) => {
  res.json({
    organizationName: "Nexus Corp",
    industry: "Financial App",
    jurisdiction: "Global Multi-Region",
    overallScore: 75,
    predictedScore: 82,
    totalViolations: 42,
    unreadAlerts: 3,
    violationsBySeverity: { critical: 4, high: 12, medium: 26, low: 0 },
    departments: [ { name: "Finance", score: 88, risk: "Low" }, { name: "Human Resources", score: 62, risk: "High" }, { name: "IT & Security", score: 94, risk: "Low" }, { name: "Operations", score: 71, risk: "Medium" } ],
    activeRegulations: await Regulation.countDocuments(),
    riskDistribution: [ { name: 'Critical', value: 4, color: '#ef4444' }, { name: 'High', value: 12, color: '#f97316' }, { name: 'Medium', value: 26, color: '#eab308' }, { name: 'Low', value: 85, color: '#10b981' } ],
    scoreLabels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
    scoreHistory: [65, 68, 70, 72, 73, 75]
  });
});

app.get('/api/compliance/analysis', (req, res) => { res.json(oldCompliance); });

app.post('/api/simulate', (req, res) => {
  const { scenario } = req.body;
  res.json({ 
      scenario, 
      predictedImpact: "-12% Risk Score", 
      costEstimate: 25000, 
      message: "Simulation Successful based on historical models." 
  });
});

app.get('/api/reports', (req, res) => {
    res.json(oldReportsObj);
});

// Advanced Phase 2 Modules
app.post('/api/copilot/query', (req, res) => { res.json({ response: "AI Model processed query based on MongoDB contexts."}) });
app.get('/api/compliance/heatmap', (req, res) => { res.json({ heatmapData: oldCompliance.crossFrameworkMatrix || [] }) });
app.get('/api/risk/score', (req, res) => { 
  res.json({ 
    overallScore: 73, target: 85, timelineDays: 45, predictedScore: 78, riskTrend: 'improving',
    riskFactors: [ { factor: "Unauthorized Data Access", weight: "High", impact: -12 }, { factor: "Missing Training", weight: "Medium", impact: -5 } ],
    departments: [
      { id: "d1", name: "IT & Security", riskLevel: "Low", score: 92, history: [88,89,89,90,91,92] },
      { id: "d2", name: "Data Operations", riskLevel: "High", score: 62, history: [50,52,55,58,60,62] }
    ]
  }); 
});
app.get('/api/analytics/predictive', (req, res) => { 
  res.json({ 
    historicalTrend: [65,68,70,72,75,76], 
    predictions: [],
    riskForecast: [
      { probability: 0.85, risk: "New EU AI Act Penalties", timeframe: "3 Months", impact: "High Risk" },
      { probability: 0.40, risk: "Cloud Breach Escalation", timeframe: "6 Months", impact: "Critical Risk" }
    ]
  }); 
});

app.get('/api/conflicts', (req, res) => {
  res.json({ conflicts: [{ id: 1, region: "EU / US", risk: "Critical", laws: ["GDPR Right to Erasure", "SEC 17a-4 Retention"], description: "Cannot delete financial user records requested via GDPR while satisfying US SEC SEC17a-4 retention.", resolution: "Segregate PII identifiers logically while maintaining hashed immutable ledger." }] });
});

app.get('/api/optimizer', (req, res) => {
  res.json({
    timeToCompliance: { targetScore: 95, daysToTarget: 45, currentVelocity: "+5/mo" },
    costOptions: [{ id: 1, issue: "Manual Data Mapping", label: "AI Automation", roi: "27x", cost: 16700, penaltyRisk: 456000, timeDays: 14 }]
  });
});

app.get('/api/dependencies', (req, res) => {
  res.json({
    nodes: [{ id: "c1", label: "Data Encryption", group: "ctrl" }, { id: "r1", label: "GDPR Art 32", group: "reg" }, { id: "r2", label: "PCI-DSS 3.4", group: "reg" }],
    links: [{ source: "c1", target: "r1", impact: "High" }, { source: "c1", target: "r2", impact: "Critical" }]
  });
});

app.get('/api/shadow-it', (req, res) => {
  res.json({ findings: [{ id: 1, practice: "Emailing plaintext passwords", risk: "Critical", detectedBy: "NLP Scanner", date: "2026-04-09", department: "HR" }] });
});

app.get('/api/evidence', (req, res) => {
  res.json({ collected: 142, missing: 3, missingItems: [{ requirement: "Annual Pen Test Report", regulation: "SOC 2", deadline: "This week" }] });
});

app.get('/api/vendors', async (req, res) => {
  try { const vendors = await Vendor.find({}); res.json({ vendors }); } 
  catch(e) { res.json({ vendors: [] }); }
});

app.get('/api/gamification', (req, res) => {
  res.json({
    totalPoints: 4200, pointsToNextLevel: 800, level: 12, nextLevel: 13,
    badges: [{ id: 1, earned: true, icon: "🛡️", name: "Zero Trust", earnedDate: "2026-03-01" }, { id: 2, earned: false, icon: "🚀", name: "Fast Fixer" }],
    leaderboard: [
      { department: "IT & Security", rank: 1, score: 98, points: 14500 },
      { department: "Finance", rank: 2, score: 92, points: 12200 },
      { department: "HR", rank: 3, score: 88, points: 10100 }
    ]
  });
});

app.get('/api/darkweb/scan', (req, res) => {
  res.json({
    status: "Alert", lastScan: new Date().toISOString(),
    findings: [{ type: "Email Credentials", count: 14, severity: "High", source: "BreachForum", detected: new Date().toISOString() }],
    affectedEmails: ["ceo@nexuscorp.com", "admin@nexuscorp.com"],
    recommendations: ["Force immediate 2FA reset", "Initiate credential rotation script"]
  });
});

app.get('/api/audit/blockchain', (req, res) => {
  res.json({ blocks: [{ blockId: "0x49fA2B", timestamp: new Date().toISOString(), event: "Internal Compliance Init", hash: "sha256:abcd1234efgh5678", prevHash: "genesis" }] });
});

app.get('/api/benchmarking', (req, res) => {
  res.json({
    industry: "FinTech", averageScore: 68, topPerformerScore: 92, bottomPerformerScore: 45, yourRank: "Top 15%",
    competitors: [
      { name: "Company A", score: 92 }, { name: "Company B", score: 85 },
      { name: "You (Nexus Corp)", score: 73 }, { name: "Company C", score: 62 }, { name: "Company D", score: 45 }
    ]
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`🚀 Compliance Platform API running at http://localhost:${PORT}`);
});
