require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { getSupabase, throwIfError } = require('../services/supabase');

if (process.env.NODE_ENV === 'production' && process.env.DEMO_MODE !== 'true') {
  console.error('Set DEMO_MODE=true explicitly to seed clearly labeled preview profiles in production.');
  process.exit(1);
}

const students = [
  { id: 'b7e3e58d-9f3b-4a3a-8f23-a10000000001', name: 'Aarav Mehta', college: 'IIT Bombay', grad_year: 2027, score: 76, strong: ['Graphs', 'DP', 'Trees'], weak: ['SQL', 'Strings', 'Greedy'], days: ['Monday', 'Wednesday', 'Saturday'], roles: ['Software Engineer', 'Backend Engineer'] },
  { id: 'b7e3e58d-9f3b-4a3a-8f23-a10000000002', name: 'Ananya Iyer', college: 'IIT Madras', grad_year: 2028, score: 68, strong: ['Arrays', 'Strings', 'Hashing'], weak: ['Graphs', 'DP', 'Trees'], days: ['Tuesday', 'Thursday', 'Sunday'], roles: ['Frontend Engineer', 'Product Designer'] },
  { id: 'b7e3e58d-9f3b-4a3a-8f23-a10000000003', name: 'Kabir Shah', college: 'BITS Pilani', grad_year: 2027, score: 82, strong: ['Greedy', 'Binary Search', 'Math'], weak: ['DP', 'Graphs', 'SQL'], days: ['Monday', 'Friday', 'Saturday'], roles: ['Software Engineer', 'Machine Learning Engineer'] },
  { id: 'b7e3e58d-9f3b-4a3a-8f23-a10000000004', name: 'Isha Verma', college: 'NIT Trichy', grad_year: 2026, score: 61, strong: ['SQL', 'Trees', 'Recursion/Backtracking'], weak: ['Arrays', 'Greedy', 'Hashing'], days: ['Wednesday', 'Thursday', 'Sunday'], roles: ['Data Engineer', 'Backend Engineer'] },
  { id: 'b7e3e58d-9f3b-4a3a-8f23-a10000000005', name: 'Rohan Das', college: 'IIIT Hyderabad', grad_year: 2028, score: 73, strong: ['DP', 'Strings', 'Sorting'], weak: ['Binary Search', 'Trees', 'Math'], days: ['Tuesday', 'Saturday', 'Sunday'], roles: ['Mobile Engineer', 'Software Engineer'] },
  { id: 'b7e3e58d-9f3b-4a3a-8f23-a10000000006', name: 'Meera Nair', college: 'Delhi Technological University', grad_year: 2027, score: 57, strong: ['Hashing', 'SQL', 'Arrays'], weak: ['Graphs', 'DP', 'Recursion/Backtracking'], days: ['Monday', 'Thursday', 'Friday'], roles: ['Frontend Engineer', 'Full Stack Engineer'] }
];

async function seed() {
  const db = getSupabase();
  const profiles = students.map(student => ({
    id: student.id,
    role: 'STUDENT',
    email: `preview-${student.id.slice(-2)}@example.invalid`,
    name: student.name,
    college: student.college,
    grad_year: student.grad_year,
    company: '',
    avatar: '',
    bio: '[DEVSWAP_SAMPLE] Fictional local preview profile; not a real student account.',
    handles: { github: '', leetcode: '' },
    availability: student.days.map(day => ({ day, start: '18:00', end: '22:00' })),
    target_roles: student.roles,
    badges: [],
    reputation: { score: 0, sessionCount: 0, ratingCount: 0, confidenceFactor: 0 },
    is_onboarded: true
  }));
  throwIfError(await db.from('profiles').upsert(profiles, { onConflict: 'id' }));
  const passports = students.map(student => ({
    user_id: student.id,
    score: student.score,
    sub_scores: { github: null, leetcode: null, projects: null },
    platform_stats: {
      github: { connected: false, username: '' },
      leetcode: { connected: false, username: '' }
    },
    strong_topics: student.strong,
    weak_topics: student.weak,
    topic_counts: Object.fromEntries([...new Set([...student.strong, ...student.weak])].map(topic => [topic, student.strong.includes(topic) ? 3 : 0]))
  }));
  throwIfError(await db.from('passports').upsert(passports, { onConflict: 'user_id' }));
  const projectSeeds = [
    ['b7e3e58d-9f3b-4a3a-8f23-a20000000001', students[0].id, 'Campus graph visualizer', 'Interactive visual exploration of shortest paths and graph traversals.', ['React', 'Graphs', 'TypeScript'], 'Frontend Engineer'],
    ['b7e3e58d-9f3b-4a3a-8f23-a20000000002', students[1].id, 'Study group finder', 'A responsive student community product with searchable profiles and saved groups.', ['React', 'JavaScript', 'UI Design'], 'Frontend Engineer'],
    ['b7e3e58d-9f3b-4a3a-8f23-a20000000003', students[2].id, 'Contest practice tracker', 'A progress dashboard that turns problem solving into a weekly practice plan.', ['Node.js', 'PostgreSQL', 'Data Visualization'], 'Software Engineer'],
    ['b7e3e58d-9f3b-4a3a-8f23-a20000000004', students[3].id, 'Lab inventory API', 'A normalized inventory service with role-based workflows and reporting.', ['Node.js', 'PostgreSQL', 'REST API'], 'Backend Engineer'],
    ['b7e3e58d-9f3b-4a3a-8f23-a20000000005', students[4].id, 'Focus buddy mobile app', 'A lightweight study timer and shared focus room for student teams.', ['Kotlin', 'Mobile', 'Firebase'], 'Mobile Engineer'],
    ['b7e3e58d-9f3b-4a3a-8f23-a20000000006', students[5].id, 'Placement prep dashboard', 'A full stack tracker for applications, practice plans, and interview notes.', ['React', 'Node.js', 'SQL'], 'Full Stack Engineer']
  ].map(([id, user_id, title, summary, skills, role]) => ({ id, user_id, title, summary, description: summary, skills, role, repo_url: '', live_url: '', cover_url: '', visibility: 'public' }));
  throwIfError(await db.from('student_projects').upsert(projectSeeds, { onConflict: 'id' }));
  console.log(`Seeded ${students.length} fictional Indian student previews and ${projectSeeds.length} portfolio projects. Local demo sessions are enabled; production excludes previews.`);
}

seed().catch(error => { console.error('[Preview seed failed]', error.message); process.exitCode = 1; });
