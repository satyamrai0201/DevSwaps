const SKILL_TERMS = [
  ['React', ['react','jsx']], ['Next.js', ['next.js','nextjs']], ['Vue', ['vue.js','vue']], ['Angular', ['angular']],
  ['Node.js', ['node.js','nodejs','express']], ['TypeScript', ['typescript','tsconfig']], ['JavaScript', ['javascript','javascript']],
  ['Python', ['python','django','flask','fastapi']], ['Java', ['java','spring boot']], ['C++', ['c++','cpp']],
  ['Go', ['golang','go language']], ['Rust', ['rust']], ['SQL', ['sql','postgres','mysql','supabase']],
  ['MongoDB', ['mongodb','mongoose']], ['REST APIs', ['rest api','restful','api']], ['GraphQL', ['graphql']],
  ['Docker', ['docker','container']], ['Kubernetes', ['kubernetes','k8s']], ['AWS', ['aws','amazon web services']],
  ['Machine Learning', ['machine learning','scikit-learn','tensorflow','pytorch']], ['Data Structures', ['data structures','algorithm','leetcode']],
  ['CSS', ['css','tailwind','sass']], ['HTML', ['html','frontend','web app']], ['Firebase', ['firebase']], ['Redis', ['redis']],
  ['WebSockets', ['websocket','socket.io','real-time']]
];
const ROLE_SKILLS = {
  software: ['Data Structures','SQL','TypeScript'], frontend: ['React','TypeScript','CSS','HTML'], backend: ['Node.js','SQL','REST APIs','Docker'],
  'full stack': ['React','Node.js','SQL','REST APIs'], data: ['Python','SQL','Machine Learning'],
  mobile: ['React','TypeScript'], devops: ['Docker','Kubernetes','AWS']
};

function extractProjectSkills(project = {}) {
  const evidence = project.github_evidence || {};
  const body = [project.title, project.summary, project.description, project.readme, evidence.description, evidence.readme, ...(project.skills || []), ...(project.topics || []), ...(evidence.skills || [])].join(' ').toLowerCase();
  const detected = SKILL_TERMS.filter(([, terms]) => terms.some(term => new RegExp(`(^|[^a-z0-9+#.])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9+#.]|$)`, 'i').test(body))).map(([skill]) => skill);
  return [...new Set([...(project.skills || []), ...(evidence.skills || []), ...detected].map(skill => String(skill).trim()).filter(Boolean))].slice(0, 30);
}

function suggestLearningSkills(projects = [], targetRoles = []) {
  const occurrences = new Map();
  projects.forEach(project => extractProjectSkills(project).forEach(skill => occurrences.set(skill, (occurrences.get(skill) || 0) + 1)));
  const canTeach = [...occurrences].filter(([, count]) => count >= 2).map(([skill, count]) => ({ skill, evidenceCount: count }));
  const evidenced = new Set(occurrences.keys());
  const goals = [...new Set(targetRoles.flatMap(role => {
    const normalized = String(role).toLowerCase();
    return Object.entries(ROLE_SKILLS).find(([key]) => normalized.includes(key))?.[1] || ROLE_SKILLS.software;
  }))];
  const wantToLearn = goals.filter(skill => !evidenced.has(skill));
  return { canTeach, wantToLearn, all: [...new Set([...occurrences.keys()])] };
}

module.exports = { extractProjectSkills, suggestLearningSkills };
