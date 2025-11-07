// Configuration Supabase - Remplacez par vos vraies clés
const SUPABASE_CONFIG = {
    url: 'https://qkxggtrmpgqjbwlaoztn.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFreGdndHJtcGdxamJ3bGFvenRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDIyMTk0MTMsImV4cCI6MjA1Nzc5NTQxM30.15FcEwSRAjCjKKKtilh4jbJ4I7NGC3WXogOHgu_i4bw'
};

// Initialiser Supabase Client
const supabase = window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);

// Fonctions Database

// Clock In - Début de journée
async function dbClockIn(agentEmail, agentName) {
    const { data, error } = await supabase
        .from('Vhours')
        .insert([
            {
                agent_email: agentEmail,
                agent_name: agentName,
                clock_in: new Date().toISOString(),
                date: new Date().toISOString().split('T')[0]
            }
        ])
        .select()
        .single();
    
    if (error) {
        console.error('Erreur Clock In:', error);
        return null;
    }
    return data;
}

// Clock Out - Fin de journée
async function dbClockOut(sessionId, clockInTime) {
    const now = new Date();
    const clockIn = new Date(clockInTime);
    const totalMinutes = Math.floor((now - clockIn) / 60000);
    
    const { data, error } = await supabase
        .from('Vhours')
        .update({
            clock_out: now.toISOString(),
            total_minutes: totalMinutes,
            is_overtime: await checkIfOvertime(sessionId, totalMinutes)
        })
        .eq('id', sessionId)
        .select()
        .single();
    
    if (error) {
        console.error('Erreur Clock Out:', error);
        return null;
    }
    return data;
}

// Vérifier session active
async function getActiveSession(agentEmail) {
    const today = new Date().toISOString().split('T')[0];
    
    const { data, error } = await supabase
        .from('Vhours')
        .select('*')
        .eq('agent_email', agentEmail)
        .eq('date', today)
        .is('clock_out', null)
        .single();
    
    if (error && error.code !== 'PGRST116') { // Ignore "no rows" error
        console.error('Erreur get session:', error);
    }
    return data;
}

// Obtenir heures de la semaine
async function getWeekHours(agentEmail) {
    const now = new Date();
    const weekNumber = getWeekNumber(now);
    const year = now.getFullYear();
    
    const { data, error } = await supabase
        .from('Vhours')
        .select('total_minutes')
        .eq('agent_email', agentEmail)
        .eq('week_number', weekNumber)
        .eq('year', year)
        .not('total_minutes', 'is', null);
    
    if (error) {
        console.error('Erreur get week hours:', error);
        return 0;
    }
    
    const totalMinutes = data.reduce((sum, record) => sum + (record.total_minutes || 0), 0);
    return Math.round(totalMinutes / 60 * 10) / 10; // Heures avec 1 décimale
}

// Vérifier heures supplémentaires
async function checkIfOvertime(agentEmail, additionalMinutes = 0) {
    const weekHours = await getWeekHours(agentEmail);
    const totalHours = weekHours + (additionalMinutes / 60);
    return totalHours > 39;
}

// Obtenir tous les agents (Manager)
async function getAllAgentsData(period = 'week', startDate = null, endDate = null) {
    let query = supabase
        .from('Vhours')
        .select('agent_email, agent_name, total_minutes, date, week_number, year');
    
    // Filtrer par période
    const now = new Date();
    
    switch(period) {
        case 'today':
            query = query.eq('date', now.toISOString().split('T')[0]);
            break;
        case 'week':
            const weekNumber = getWeekNumber(now);
            query = query
                .eq('week_number', weekNumber)
                .eq('year', now.getFullYear());
            break;
        case 'month':
            query = query
                .eq('month_number', now.getMonth() + 1)
                .eq('year', now.getFullYear());
            break;
        case 'custom':
            if (startDate && endDate) {
                query = query
                    .gte('date', startDate)
                    .lte('date', endDate);
            }
            break;
    }
    
    const { data, error } = await query;
    
    if (error) {
        console.error('Erreur get all agents:', error);
        return [];
    }
    
    // Grouper par agent
    const agentsMap = new Map();
    
    data.forEach(record => {
        if (!record.total_minutes) return;
        
        const key = record.agent_email;
        if (!agentsMap.has(key)) {
            agentsMap.set(key, {
                name: record.agent_name,
                email: record.agent_email,
                totalMinutes: 0,
                days: new Set()
            });
        }
        
        const agent = agentsMap.get(key);
        agent.totalMinutes += record.total_minutes;
        agent.days.add(record.date);
    });
    
    // Convertir en array avec calculs
    const agents = Array.from(agentsMap.values()).map(agent => {
        const hours = Math.round(agent.totalMinutes / 60 * 10) / 10;
        const overtime = Math.max(0, hours - 39);
        
        return {
            name: agent.name,
            email: agent.email,
            hours: hours,
            overtime: Math.round(overtime * 10) / 10,
            daysWorked: agent.days.size,
            averagePerDay: Math.round((agent.totalMinutes / agent.days.size / 60) * 10) / 10
        };
    });
    
    return agents.sort((a, b) => b.hours - a.hours);
}

// Obtenir historique agent
async function getAgentHistory(agentEmail, limit = 30) {
    const { data, error } = await supabase
        .from('Vhours')
        .select('*')
        .eq('agent_email', agentEmail)
        .order('date', { ascending: false })
        .limit(limit);
    
    if (error) {
        console.error('Erreur get history:', error);
        return [];
    }
    
    return data.map(record => ({
        date: record.date,
        clockIn: record.clock_in ? new Date(record.clock_in).toLocaleTimeString('fr-FR') : '-',
        clockOut: record.clock_out ? new Date(record.clock_out).toLocaleTimeString('fr-FR') : '-',
        hours: record.total_minutes ? Math.round(record.total_minutes / 60 * 10) / 10 : 0,
        isOvertime: record.is_overtime
    }));
}

// Utilitaires

// Obtenir numéro de semaine
function getWeekNumber(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

// Exporter données (Manager)
async function exportToCSV(period) {
    const agents = await getAllAgentsData(period);
    
    let csv = 'Agent,Email,Heures travaillées,Heures sup.,Jours travaillés,Moyenne/jour\n';
    
    agents.forEach(agent => {
        csv += `${agent.name},${agent.email},${agent.hours},${agent.overtime},${agent.daysWorked},${agent.averagePerDay}\n`;
    });
    
    // Télécharger le fichier
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voyey-pointeuse-${period}-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
}

// Statistiques temps réel
async function getRealTimeStats() {
    const today = new Date().toISOString().split('T')[0];
    
    const { data, error } = await supabase
        .from('Vhours')
        .select('agent_name, clock_in')
        .eq('date', today)
        .is('clock_out', null);
    
    if (error) {
        console.error('Erreur real-time stats:', error);
        return { activeAgents: 0, list: [] };
    }
    
    return {
        activeAgents: data.length,
        list: data.map(record => ({
            name: record.agent_name,
            since: new Date(record.clock_in).toLocaleTimeString('fr-FR')
        }))
    };
}

// Fonction pour intégration dans le HTML principal
function integrateSupabase() {
    // Remplacer les fonctions simulées par les vraies
    window.clockIn = async function() {
        const session = await dbClockIn(currentUser.email, currentUser.name);
        if (session) {
            localStorage.setItem('activeSession', JSON.stringify(session));
            // Mettre à jour l'UI
            document.getElementById('startBtn').disabled = true;
            document.getElementById('finishBtn').disabled = false;
            workStartTime = new Date(session.clock_in);
            startWorkTimer();
            showSuccess('Pointage d\'entrée enregistré !');
            loadAgentData();
        } else {
            showError('Erreur lors du pointage');
        }
    };
    
    window.clockOut = async function() {
        const session = JSON.parse(localStorage.getItem('activeSession'));
        if (session) {
            const result = await dbClockOut(session.id, session.clock_in);
            if (result) {
                localStorage.removeItem('activeSession');
                // Mettre à jour l'UI
                document.getElementById('startBtn').disabled = false;
                document.getElementById('finishBtn').disabled = true;
                stopWorkTimer();
                showSuccess('Pointage de sortie enregistré !');
                loadAgentData();
            } else {
                showError('Erreur lors du pointage de sortie');
            }
        }
    };
    
    window.loadAgentData = async function() {
        const weekHours = await getWeekHours(currentUser.email);
        const maxHours = 39;
        const overtimeThreshold = 43;
        
        document.getElementById('weekHours').textContent = weekHours + 'h';
        document.getElementById('remainingHours').textContent = 
            Math.max(0, maxHours - weekHours) + 'h';
        
        const overtime = Math.max(0, weekHours - maxHours);
        document.getElementById('overtimeHours').textContent = overtime + 'h';
        
        // Progress bar
        const progress = (weekHours / overtimeThreshold) * 100;
        const progressBar = document.getElementById('weekProgress');
        progressBar.style.width = Math.min(100, progress) + '%';
        
        progressBar.classList.remove('warning', 'danger');
        if (weekHours > overtimeThreshold) {
            progressBar.classList.add('danger');
        } else if (weekHours > maxHours) {
            progressBar.classList.add('warning');
        }
    };
    
    window.checkCurrentSession = async function() {
        const session = await getActiveSession(currentUser.email);
        if (session) {
            localStorage.setItem('activeSession', JSON.stringify(session));
            document.getElementById('startBtn').disabled = true;
            document.getElementById('finishBtn').disabled = false;
            workStartTime = new Date(session.clock_in);
            startWorkTimer();
        }
    };
    
    window.loadManagerData = async function() {
        const period = document.getElementById('periodFilter').value;
        let startDate = null, endDate = null;
        
        if (period === 'custom') {
            startDate = document.getElementById('startDate').value;
            endDate = document.getElementById('endDate').value;
        }
        
        const agents = await getAllAgentsData(period, startDate, endDate);
        displayAgentsGrid(agents);
        
        // Afficher stats temps réel
        const realTime = await getRealTimeStats();
        if (realTime.activeAgents > 0) {
            console.log(`${realTime.activeAgents} agent(s) actif(s)`, realTime.list);
        }
    };
}