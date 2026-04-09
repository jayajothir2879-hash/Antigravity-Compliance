const mongoose = require('mongoose');
require('dotenv').config();
const connectDB = require('./config/db');

// Models
const User = require('./models/User');
const Regulation = require('./models/Regulation');
const ComplianceRecord = require('./models/ComplianceRecord');
const Vendor = require('./models/Vendor');
const Alert = require('./models/Alert');
const EvidenceLog = require('./models/EvidenceLog');

// Old JSON Mock Data for richness
const oldRegs = require('./data/regulations.json');
const oldAlerts = require('./data/alerts.json');

const seedDatabase = async () => {
  try {
    await connectDB();
    console.log('🌱 Data Seed Engine Started...');

    // Clear DB
    await Promise.all([
      User.deleteMany(),
      Regulation.deleteMany(),
      ComplianceRecord.deleteMany(),
      Vendor.deleteMany(),
      Alert.deleteMany(),
      EvidenceLog.deleteMany()
    ]);

    console.log('🧹 Existing data wiped.');

    // 1. Seed Users
    const adminUser = await User.create({
      name: 'Admin Nexus',
      email: 'admin@nexuscorp.com',
      password: 'password123',
      role: 'admin'
    });

    // 2. Seed Regulations
    // Add User's specific sample data first:
    const regPromises = [];
    regPromises.push(Regulation.create({
      title: "Data Privacy Rule",
      region: "India",
      description: "User data must be encrypted and protected",
      riskLevel: "High",
      tags: ["Privacy", "Encryption"],
      simplifiedText: "If you collect data from Indian users, you must scramble it so hackers can't read it."
    }));

    // Add rich old data
    for (const r of oldRegs) {
      regPromises.push(Regulation.create({
        title: r.title,
        region: r.jurisdiction,
        description: r.summary,
        riskLevel: r.severity,
        tags: r.tags,
        simplifiedText: r.simplifiedText
      }));
    }
    const createdRegs = await Promise.all(regPromises);

    // 3. Seed Compliance Records
    // User's specific sample:
    await ComplianceRecord.create({
      companyName: "ABC Tech",
      regulationId: createdRegs[0]._id, // The India Privacy Rule
      status: "Non-Compliant",
      riskScore: 85,
      costEstimate: 50000,
      timeToFix: 7,
      department: "IT"
    });

    // Generate some records for the rich data
    await ComplianceRecord.create({
      companyName: "Nexus Corp",
      regulationId: createdRegs[1]._id,
      status: "Compliant",
      riskScore: 12,
      costEstimate: 0,
      timeToFix: 0,
      department: "Legal"
    });
    
    await ComplianceRecord.create({
      companyName: "Nexus Corp",
      regulationId: createdRegs[2]._id,
      status: "Non-Compliant",
      riskScore: 78,
      costEstimate: 12000,
      timeToFix: 14,
      department: "Marketing"
    });

    // 4. Seed Vendors
    await Vendor.create({
      name: "CloudSecure Ltd",
      serviceType: "Cloud Storage",
      trustScore: 78,
      complianceStatus: "Medium Risk"
    });
    await Vendor.create({
      name: "AWS Cloud",
      serviceType: "Infrastructure",
      trustScore: 98,
      complianceStatus: "Low Risk"
    });

    // 5. Seed Alerts
    if (oldAlerts && oldAlerts.length > 0) {
        for (const a of oldAlerts) {
            await Alert.create({
                message: a.message || a.title,
                severity: a.severity || a.type === 'critical' ? 'Critical' : 'High'
            });
        }
    }

    console.log('✅ Database Seeded Successfully!');
    process.exit();
  } catch (err) {
    console.error(`❌ Seeder Error: ${err.message}`);
    process.exit(1);
  }
};

seedDatabase();
