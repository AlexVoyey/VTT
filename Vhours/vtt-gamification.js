// ========================================
// VTT GAMIFICATION - LOGIQUE JAVASCRIPT
// ========================================

// Configuration
const SUPABASE_URL = 'https://qkxggtrmpgqjbwlaoztn.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFreGdndHJtcGdxamJ3bGFvenRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDIyMTk0MTMsImV4cCI6MjA1Nzc5NTQxM30.15FcEwSRAjCjKKKtilh4jbJ4I7NGC3WXogOHgu_i4bw';
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentUser = null;
let currentRole = 'agent';

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    checkAuth();
    await loadGamificationData();
});

function checkAuth() {
    const saved = localStorage.getItem('vttUser');
    if (saved) {
        currentUser = JSON.parse(saved);
        
        // Auto-select role based on user
        if (currentUser.role === 'manager') {
            currentRole = 'manager';
            document.getElementById('btnManager').classList.add('active');
            document.getElementById('btnAgent').classList.remove('active');
        }
    } else {
        // Redirect to login
        window.location.href = 'vtt-v2-complete.html';
    }
}

function showRole(role) {
    currentRole = role;
    
    // Update buttons
    document.querySelectorAll('.role-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    if (role === 'agent') {
        document.getElementById('btnAgent').classList.add('active');
    } else {
        document.getElementById('btnManager').classList.add('active');
    }
    
    // Reload data
    loadGamificationData();
}

async function loadGamificationData() {
    if (!currentUser) return;
    
    document.getElementById('loadingSection').classList.remove('hidden');
    document.getElementById('agentView').classList.add('hidden');
    document.getElementById('managerView').classList.add('hidden');
    
    try {
        if (currentRole === 'agent') {
            await loadAgentData();
        } else {
            await loadManagerData();
        }
    } catch (err) {
        console.error('Load gamification error:', err);
        document.getElementById('totalScore').textContent = 'Erreur';
    } finally {
        document.getElementById('loadingSection').classList.add('hidden');
    }
}

// ========================================
// AGENT DATA
// ========================================

async function loadAgentData() {
    try {
        const today = new Date();
        const weekStart = getWeekStart(today);
        
        // Charger les points de la semaine
        const { data: weekPoints, error } = await supabase
            .from('gamification_points')
            .select('*')
            .eq('agent_email', currentUser.email)
            .eq('week_start', weekStart.toISOString().split('T')[0])
            .order('date', { ascending: true });
        
        if (error) {
            console.error('Error loading points:', error);
            return;
        }
        
        // Calculer le total de la semaine
        const weekTotal = weekPoints ? weekPoints.reduce((sum, p) => 
            sum + p.daily_total + p.weekly_total, 0) : 0;
        
        document.getElementById('totalScore').textContent = weekTotal + ' pts';
        
        // Afficher les détails
        renderAgentView(weekPoints, weekStart, today);
        
        // Charger le classement
        await loadLeaderboard(weekStart);
        
        document.getElementById('agentView').classList.remove('hidden');
        
    } catch (err) {
        console.error('Load agent data error:', err);
    }
}

function renderAgentView(weekPoints, weekStart, today) {
    const todayStr = today.toISOString().split('T')[0];
    const todayPoints = weekPoints ? weekPoints.find(p => p.date === todayStr) : null;
    
    // Calculer les stats hebdomadaires
    const totalMinutes = weekPoints ? weekPoints.reduce((sum, p) => sum + p.total_minutes_worked, 0) : 0;
    const daysWorked = weekPoints ? weekPoints.length : 0;
    const punctualDays = weekPoints ? weekPoints.filter(p => p.was_punctual).length : 0;
    const properBreaks = weekPoints ? weekPoints.filter(p => p.had_proper_break).length : 0;
    
    const totalHours = Math.floor(totalMinutes / 60);
    const totalMins = totalMinutes % 60;
    const weekProgress = ((totalMinutes / 2340) * 100).toFixed(0); // 2340 = 39h
    
    const html = `
        <!-- Explanation -->
        <div class="explanation-box">
            <h4>💡 Comment gagner des points ?</h4>
            <ul>
                <li>Respectez vos horaires de planning</li>
                <li>Pointez tous vos jours de travail</li>
                <li>Atteignez exactement 39h par semaine</li>
                <li>Prenez votre pause déjeuner (1h)</li>
            </ul>
        </div>

        <!-- Daily Points -->
        <div class="section">
            <h3>📅 Points Quotidiens</h3>
            <p class="section-subtitle">Gagnez ces points chaque jour travaillé</p>
            
            <div class="points-grid">
                <div class="point-card ${todayPoints && todayPoints.was_punctual ? 'earned' : ''}">
                    <div class="point-header">
                        <span class="point-icon">⏰</span>
                        <span class="point-value">+${todayPoints ? todayPoints.punctuality_points : 50} pts</span>
                    </div>
                    <div class="point-title">Ponctualité</div>
                    <div class="point-desc">
                        Arriver à l'heure prévue au planning (±5 minutes de tolérance)
                    </div>
                    <div class="point-status ${todayPoints && todayPoints.was_punctual ? 'status-completed' : 'status-locked'}">
                        ${todayPoints && todayPoints.was_punctual ? '✓ Gagné aujourd\'hui' : '🔒 Pas encore'}
                    </div>
                </div>

                <div class="point-card ${todayPoints && todayPoints.had_double_clock ? 'earned' : ''}">
                    <div class="point-header">
                        <span class="point-icon">📍</span>
                        <span class="point-value">+${todayPoints ? todayPoints.double_clock_points : 30} pts</span>
                    </div>
                    <div class="point-title">Double Pointage</div>
                    <div class="point-desc">
                        Pointer le matin ET l'après-midi comme prévu
                    </div>
                    <div class="point-status ${todayPoints && todayPoints.had_double_clock ? 'status-completed' : 'status-locked'}">
                        ${todayPoints && todayPoints.had_double_clock ? '✓ Gagné aujourd\'hui' : '🔒 Pas encore'}
                    </div>
                </div>

                <div class="point-card ${todayPoints && todayPoints.had_proper_break ? 'earned' : ''}">
                    <div class="point-header">
                        <span class="point-icon">🍽️</span>
                        <span class="point-value">+${todayPoints ? todayPoints.break_points : 20} pts</span>
                    </div>
                    <div class="point-title">Pause Respectée</div>
                    <div class="point-desc">
                        Prendre une pause déjeuner entre 45min et 1h15
                    </div>
                    <div class="point-status ${todayPoints && todayPoints.had_proper_break ? 'status-completed' : todayPoints && todayPoints.break_minutes > 0 ? 'status-progress' : 'status-locked'}">
                        ${todayPoints && todayPoints.had_proper_break ? '✓ Gagné aujourd\'hui' : 
                          todayPoints && todayPoints.break_minutes > 0 ? `⏱️ En cours (${todayPoints.break_minutes} min)` : '🔒 Pas encore'}
                    </div>
                </div>

                <div class="point-card ${todayPoints && todayPoints.reached_daily_goal ? 'earned' : ''}">
                    <div class="point-header">
                        <span class="point-icon">✅</span>
                        <span class="point-value">+${todayPoints ? todayPoints.daily_goal_points : 40} pts</span>
                    </div>
                    <div class="point-title">Objectif Quotidien</div>
                    <div class="point-desc">
                        Travailler 7h50 dans la journée (±15 minutes)
                    </div>
                    <div class="point-status ${todayPoints && todayPoints.reached_daily_goal ? 'status-completed' : 'status-locked'}">
                        ${todayPoints && todayPoints.reached_daily_goal ? '✓ Gagné aujourd\'hui' : 
                          todayPoints ? `${Math.floor(todayPoints.total_minutes_worked/60)}h${todayPoints.total_minutes_worked%60}` : '🔒 Pas encore'}
                    </div>
                </div>
            </div>
        </div>

        <!-- Weekly Points -->
        <div class="section">
            <h3>📊 Points Hebdomadaires</h3>
            <p class="section-subtitle">Bonus pour une bonne semaine de travail</p>
            
            <div class="points-grid">
                <div class="point-card">
                    <div class="point-header">
                        <span class="point-icon">🎯</span>
                        <span class="point-value">+200 pts</span>
                    </div>
                    <div class="point-title">Semaine Parfaite</div>
                    <div class="point-desc">
                        Atteindre exactement 39h00 dans la semaine
                    </div>
                    <div class="progress-wrapper">
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: ${weekProgress}%"></div>
                        </div>
                        <div class="progress-text">${totalHours}h${String(totalMins).padStart(2, '0')} / 39h00</div>
                    </div>
                    <div class="point-status status-progress">
                        ⏱️ En cours - ${weekProgress}%
                    </div>
                </div>

                <div class="point-card">
                    <div class="point-header">
                        <span class="point-icon">📅</span>
                        <span class="point-value">+100 pts</span>
                    </div>
                    <div class="point-title">Assiduité</div>
                    <div class="point-desc">
                        Pointer tous les jours prévus au planning (5 jours)
                    </div>
                    <div class="progress-wrapper">
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: ${(daysWorked/5)*100}%"></div>
                        </div>
                        <div class="progress-text">${daysWorked} / 5 jours</div>
                    </div>
                    <div class="point-status status-progress">
                        ⏱️ En cours - ${Math.round((daysWorked/5)*100)}%
                    </div>
                </div>

                <div class="point-card ${punctualDays === daysWorked && daysWorked > 0 ? 'earned' : ''}">
                    <div class="point-header">
                        <span class="point-icon">🔥</span>
                        <span class="point-value">+150 pts</span>
                    </div>
                    <div class="point-title">Régularité</div>
                    <div class="point-desc">
                        Arriver à l'heure tous les jours de la semaine
                    </div>
                    <div class="progress-wrapper">
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: ${daysWorked > 0 ? (punctualDays/daysWorked)*100 : 0}%"></div>
                        </div>
                        <div class="progress-text">${punctualDays} / ${daysWorked} jours</div>
                    </div>
                    <div class="point-status ${punctualDays === daysWorked && daysWorked > 0 ? 'status-completed' : 'status-progress'}">
                        ${punctualDays === daysWorked && daysWorked > 0 ? '✓ Gagné cette semaine !' : `⏱️ En cours`}
                    </div>
                </div>

                <div class="point-card ${properBreaks === daysWorked && daysWorked > 0 ? 'earned' : ''}">
                    <div class="point-header">
                        <span class="point-icon">🥗</span>
                        <span class="point-value">+80 pts</span>
                    </div>
                    <div class="point-title">Pauses Complètes</div>
                    <div class="point-desc">
                        Prendre toutes les pauses déjeuner (5 pauses)
                    </div>
                    <div class="progress-wrapper">
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: ${daysWorked > 0 ? (properBreaks/daysWorked)*100 : 0}%"></div>
                        </div>
                        <div class="progress-text">${properBreaks} / ${daysWorked} pauses</div>
                    </div>
                    <div class="point-status ${properBreaks === daysWorked && daysWorked > 0 ? 'status-completed' : 'status-progress'}">
                        ${properBreaks === daysWorked && daysWorked > 0 ? '✓ Gagné cette semaine !' : `⏱️ En cours`}
                    </div>
                </div>
            </div>
        </div>

        <!-- Leaderboard -->
        <div class="section">
            <h3>📊 Classement de la Semaine</h3>
            <p class="section-subtitle">Top 5 des agents VOYEY</p>
            <div class="leaderboard" id="leaderboardContainer">
                <div class="loading">
                    <div class="spinner"></div>
                    <p>Chargement du classement...</p>
                </div>
            </div>
        </div>
    `;
    
    document.getElementById('agentView').innerHTML = html;
}

async function loadLeaderboard(weekStart) {
    try {
        const weekStartStr = weekStart.toISOString().split('T')[0];
        
        // Charger le classement depuis la vue
        const { data, error } = await supabase
            .from('leaderboard_weekly')
            .select('*')
            .eq('week_start', weekStartStr)
            .order('total_points', { ascending: false })
            .limit(5);
        
        if (error) {
            console.error('Error loading leaderboard:', error);
            return;
        }
        
        let html = '';
        
        if (data && data.length > 0) {
            data.forEach((agent, index) => {
                const rank = index + 1;
                const rankClass = rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : '';
                const rankEmoji = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank;
                const isCurrentUser = agent.agent_email === currentUser.email;
                
                html += `
                    <div class="leaderboard-item ${isCurrentUser ? 'highlight' : ''}">
                        <div class="rank ${rankClass}">${rankEmoji}</div>
                        <div class="agent-info">
                            <div class="agent-name">${agent.agent_name}${isCurrentUser ? ' (Vous)' : ''}</div>
                            <div class="agent-details">
                                ${Math.floor(agent.daily_points / 140)} jours • ${formatMinutesToHours(agent.daily_points * 6)} travaillées
                            </div>
                        </div>
                        <div class="points-display">${agent.total_points} pts</div>
                    </div>
                `;
            });
        } else {
            html = '<p style="text-align: center; color: #666;">Aucune donnée disponible</p>';
        }
        
        document.getElementById('leaderboardContainer').innerHTML = html;
        
    } catch (err) {
        console.error('Load leaderboard error:', err);
    }
}

// ========================================
// MANAGER DATA
// ========================================

// ========================================
// MANAGER DATA
// ========================================

async function loadManagerData() {
    try {
        const today = new Date();
        const weekStart = getWeekStart(today);
        const weekStartStr = weekStart.toISOString().split('T')[0];
        
        // Charger les points du manager
        const { data: managerPoints, error } = await supabase
            .from('gamification_manager_points')
            .select('*')
            .eq('manager_email', currentUser.email)
            .eq('week_start', weekStartStr)
            .single();
        
        if (error && error.code !== 'PGRST116') { // PGRST116 = no rows
            console.error('Error loading manager points:', error);
        }
        
        // Calculer le total
        const weekTotal = managerPoints ? managerPoints.weekly_total : 0;
        document.getElementById('totalScore').textContent = weekTotal + ' pts';
        
        // Charger les stats de l'équipe
        const teamStats = await loadTeamStats(weekStart);
        
        // Afficher la vue
        renderManagerView(managerPoints, teamStats, weekStart);
        
        // Charger le classement managers
        await loadManagerLeaderboard(weekStart);
        
        document.getElementById('managerView').classList.remove('hidden');
        
    } catch (err) {
        console.error('Load manager data error:', err);
        document.getElementById('totalScore').textContent = 'Erreur';
    }
}

async function loadTeamStats(weekStart) {
    try {
        const weekStartStr = weekStart.toISOString().split('T')[0];
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekEnd.getDate() + 6);
        const weekEndStr = weekEnd.toISOString().split('T')[0];
        
        // Récupérer le secteur du manager
        const { data: userData } = await supabase
            .from('users')
            .select('sector')
            .eq('email', currentUser.email)
            .single();
        
        if (!userData || !userData.sector) {
            return null;
        }
        
        // Récupérer tous les agents du secteur
        const { data: teamAgents } = await supabase
            .from('users')
            .select('email, first_name, last_name')
            .eq('sector', userData.sector)
            .eq('role', 'agent');
        
        if (!teamAgents || teamAgents.length === 0) {
            return {
                teamSize: 0,
                punctualityRate: 0,
                avgHours: 0,
                properBreaksRate: 100,
                absences: 0
            };
        }
        
        const teamEmails = teamAgents.map(a => a.email);
        
        // Récupérer les points de l'équipe pour cette semaine
        const { data: teamPoints } = await supabase
            .from('gamification_points')
            .select('*')
            .in('agent_email', teamEmails)
            .eq('week_start', weekStartStr);
        
        if (!teamPoints || teamPoints.length === 0) {
            return {
                teamSize: teamAgents.length,
                punctualityRate: 0,
                avgHours: 0,
                properBreaksRate: 100,
                absences: 0
            };
        }
        
        // Calculer les stats
        const totalEntries = teamPoints.length;
        const punctualEntries = teamPoints.filter(p => p.was_punctual).length;
        const properBreaks = teamPoints.filter(p => p.had_proper_break).length;
        const totalMinutes = teamPoints.reduce((sum, p) => sum + p.total_minutes_worked, 0);
        
        // Calculer les absences (jours planifiés non pointés)
        const { data: plannedShifts } = await supabase
            .from('shifts')
            .select('agent_id, date')
            .in('agent_id', teamEmails)
            .gte('date', weekStartStr)
            .lte('date', weekEndStr);
        
        const { data: actualClocks } = await supabase
            .from('vhours')
            .select('agent_email, date')
            .in('agent_email', teamEmails)
            .gte('date', weekStartStr)
            .lte('date', weekEndStr);
        
        const plannedCount = plannedShifts ? plannedShifts.length : 0;
        const actualCount = actualClocks ? actualClocks.length : 0;
        const absences = Math.max(0, plannedCount - actualCount);
        
        return {
            teamSize: teamAgents.length,
            punctualityRate: totalEntries > 0 ? Math.round((punctualEntries / totalEntries) * 100) : 0,
            avgHours: totalEntries > 0 ? (totalMinutes / totalEntries / 60).toFixed(2) : 0,
            properBreaksRate: totalEntries > 0 ? Math.round((properBreaks / totalEntries) * 100) : 100,
            absences: absences
        };
        
    } catch (err) {
        console.error('Load team stats error:', err);
        return null;
    }
}

function renderManagerView(managerPoints, teamStats, weekStart) {
    const hasPoints = managerPoints !== null;
    const stats = teamStats || {
        teamSize: 0,
        punctualityRate: 0,
        avgHours: 0,
        properBreaksRate: 100,
        absences: 0
    };
    
    const html = `
        <!-- Explanation -->
        <div class="explanation-box">
            <h4>💡 Comment gagner des points en tant que Manager ?</h4>
            <ul>
                <li>Créez les plannings à temps (avant jeudi 18h)</li>
                <li>Assurez-vous que tous les postes sont couverts</li>
                <li>Évitez les conflits d'horaires</li>
                <li>Aidez votre équipe à respecter les plannings</li>
            </ul>
        </div>

        <!-- Weekly Points -->
        <div class="section">
            <h3>📋 Points Hebdomadaires Manager</h3>
            <p class="section-subtitle">Gagnez des points pour une bonne gestion d'équipe</p>
            
            <div class="points-grid">
                <div class="point-card ${hasPoints && managerPoints.planning_on_time_points > 0 ? 'earned' : ''}">
                    <div class="point-header">
                        <span class="point-icon">📅</span>
                        <span class="point-value">+${hasPoints ? managerPoints.planning_on_time_points : 100} pts</span>
                    </div>
                    <div class="point-title">Planning à Temps</div>
                    <div class="point-desc">
                        Créer et publier le planning avant jeudi 18h
                    </div>
                    <div class="point-status ${hasPoints && managerPoints.planning_on_time_points > 0 ? 'status-completed' : 'status-locked'}">
                        ${hasPoints && managerPoints.planning_on_time_points > 0 ? '✓ Gagné cette semaine' : '🔒 Pas encore'}
                    </div>
                </div>

                <div class="point-card ${hasPoints && managerPoints.full_coverage_points > 0 ? 'earned' : ''}">
                    <div class="point-header">
                        <span class="point-icon">✅</span>
                        <span class="point-value">+${hasPoints ? managerPoints.full_coverage_points : 150} pts</span>
                    </div>
                    <div class="point-title">100% Couverture</div>
                    <div class="point-desc">
                        Tous les postes couverts pour la semaine (aucun trou)
                    </div>
                    <div class="point-status ${hasPoints && managerPoints.full_coverage_points > 0 ? 'status-completed' : 'status-locked'}">
                        ${hasPoints && managerPoints.full_coverage_points > 0 ? '✓ Gagné cette semaine' : '🔒 Pas encore'}
                    </div>
                </div>

                <div class="point-card ${hasPoints && managerPoints.no_conflicts_points > 0 ? 'earned' : ''}">
                    <div class="point-header">
                        <span class="point-icon">🔧</span>
                        <span class="point-value">+${hasPoints ? managerPoints.no_conflicts_points : 80} pts</span>
                    </div>
                    <div class="point-title">Sans Conflit</div>
                    <div class="point-desc">
                        Aucun conflit d'horaire ou superposition dans le planning
                    </div>
                    <div class="point-status ${hasPoints && managerPoints.no_conflicts_points > 0 ? 'status-completed' : 'status-locked'}">
                        ${hasPoints && managerPoints.no_conflicts_points > 0 ? '✓ Gagné cette semaine' : 
                          hasPoints && managerPoints.planning_conflicts > 0 ? `⚠️ ${managerPoints.planning_conflicts} conflit(s)` : '🔒 Pas encore'}
                    </div>
                </div>

                <div class="point-card ${hasPoints && managerPoints.team_discipline_points > 0 ? 'earned' : ''}">
                    <div class="point-header">
                        <span class="point-icon">👥</span>
                        <span class="point-value">+${hasPoints ? managerPoints.team_discipline_points : 200} pts</span>
                    </div>
                    <div class="point-title">Équipe Disciplinée</div>
                    <div class="point-desc">
                        Plus de 90% de respect du planning par l'équipe
                    </div>
                    <div class="progress-wrapper">
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: ${stats.punctualityRate}%"></div>
                        </div>
                        <div class="progress-text">${stats.punctualityRate}% de respect</div>
                    </div>
                    <div class="point-status ${hasPoints && managerPoints.team_discipline_points > 0 ? 'status-completed' : 'status-progress'}">
                        ${hasPoints && managerPoints.team_discipline_points > 0 ? '✓ Gagné cette semaine' : `⏱️ En cours - ${stats.punctualityRate}%`}
                    </div>
                </div>
            </div>
        </div>

        <!-- Team Performance -->
        <div class="section">
            <h3>👥 Performance de l'Équipe</h3>
            <p class="section-subtitle">Statistiques de votre équipe cette semaine</p>
            
            <div class="points-grid">
                <div class="point-card" style="border-color: ${stats.punctualityRate >= 90 ? 'var(--success)' : stats.punctualityRate >= 70 ? 'var(--warning)' : 'var(--danger)'};">
                    <div class="point-header">
                        <span class="point-icon">✅</span>
                        <span class="point-value">${stats.punctualityRate}%</span>
                    </div>
                    <div class="point-title">Taux de Ponctualité</div>
                    <div class="point-desc">
                        ${stats.teamSize} agents dans votre équipe
                    </div>
                </div>

                <div class="point-card" style="border-color: ${stats.avgHours >= 7 && stats.avgHours <= 8 ? 'var(--success)' : 'var(--warning)'};">
                    <div class="point-header">
                        <span class="point-icon">📊</span>
                        <span class="point-value">${stats.avgHours}h</span>
                    </div>
                    <div class="point-title">Moyenne Heures/Jour</div>
                    <div class="point-desc">
                        ${stats.avgHours >= 7.5 && stats.avgHours <= 8 ? 'Très proche de l\'objectif 7h50' : 'À ajuster'}
                    </div>
                </div>

                <div class="point-card" style="border-color: ${stats.properBreaksRate === 100 ? 'var(--success)' : 'var(--warning)'};">
                    <div class="point-header">
                        <span class="point-icon">🍽️</span>
                        <span class="point-value">${stats.properBreaksRate}%</span>
                    </div>
                    <div class="point-title">Pauses Respectées</div>
                    <div class="point-desc">
                        ${stats.properBreaksRate === 100 ? 'Toutes les pauses déjeuner prises' : 'Quelques pauses manquées'}
                    </div>
                </div>

                <div class="point-card" style="border-color: ${stats.absences === 0 ? 'var(--success)' : stats.absences <= 2 ? 'var(--warning)' : 'var(--danger)'};">
                    <div class="point-header">
                        <span class="point-icon">${stats.absences === 0 ? '✅' : '⚠️'}</span>
                        <span class="point-value">${stats.absences}</span>
                    </div>
                    <div class="point-title">Absences</div>
                    <div class="point-desc">
                        ${stats.absences === 0 ? 'Aucune absence cette semaine' : `${stats.absences} absence(s) non justifiée(s)`}
                    </div>
                </div>
            </div>
        </div>

        <!-- Manager Leaderboard -->
        <div class="section">
            <h3>📊 Classement Managers</h3>
            <p class="section-subtitle">Top managers VOYEY cette semaine</p>
            <div class="leaderboard" id="managerLeaderboardContainer">
                <div class="loading">
                    <div class="spinner"></div>
                    <p>Chargement du classement...</p>
                </div>
            </div>
        </div>
    `;
    
    document.getElementById('managerView').innerHTML = html;
}

async function loadManagerLeaderboard(weekStart) {
    try {
        const weekStartStr = weekStart.toISOString().split('T')[0];
        
        // Charger le classement depuis la vue
        const { data, error } = await supabase
            .from('leaderboard_managers')
            .select('*')
            .eq('week_start', weekStartStr)
            .order('total_points', { ascending: false })
            .limit(5);
        
        if (error) {
            console.error('Error loading manager leaderboard:', error);
            return;
        }
        
        let html = '';
        
        if (data && data.length > 0) {
            data.forEach((manager, index) => {
                const rank = index + 1;
                const rankClass = rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : '';
                const rankEmoji = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank;
                const isCurrentUser = manager.manager_email === currentUser.email;
                
                html += `
                    <div class="leaderboard-item ${isCurrentUser ? 'highlight' : ''}">
                        <div class="rank ${rankClass}">${rankEmoji}</div>
                        <div class="agent-info">
                            <div class="agent-name">${manager.manager_name}${isCurrentUser ? ' (Vous)' : ''}</div>
                            <div class="agent-details">
                                ${manager.team_size} agents • ${manager.team_punctuality_rate}% ponctualité • ${manager.planning_conflicts} conflit(s)
                            </div>
                        </div>
                        <div class="points-display">${manager.total_points} pts</div>
                    </div>
                `;
            });
        } else {
            html = '<p style="text-align: center; color: #666;">Aucune donnée disponible pour le classement</p>';
        }
        
        document.getElementById('managerLeaderboardContainer').innerHTML = html;
        
    } catch (err) {
        console.error('Load manager leaderboard error:', err);
    }
}

// ========================================
// UTILITY FUNCTIONS
// ========================================

function getWeekStart(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
}

function formatMinutesToHours(minutes) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h${String(mins).padStart(2, '0')}`;
}

// Auto-refresh every 30 seconds
setInterval(() => {
    if (document.visibilityState === 'visible') {
        loadGamificationData();
    }
}, 30000);