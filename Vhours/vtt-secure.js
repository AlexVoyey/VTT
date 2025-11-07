// ========================================
// VTT - SYSTÈME DE SÉCURITÉ NFC
// ========================================

class VTTSecurityManager {
    constructor(supabaseClient) {
        this.supabase = supabaseClient;
        this.TOKEN_VALIDITY_MINUTES = 5; // Durée de validité du token NFC
        this.DAILY_CHECK_REQUIRED = true; // Forcer un nouveau scan chaque jour
    }

    // Génère un token NFC unique
    generateNFCToken() {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substring(2, 10);
        const date = new Date().toISOString().split('T')[0].replace(/-/g, '_');
        return `voyey_${date}_${random}`;
    }

    // Vérifie si l'accès est autorisé (appelé au chargement de l'app)
    async checkAccess() {
        try {
            // 1. Vérifier le token dans l'URL
            const urlParams = new URLSearchParams(window.location.search);
            const nfcToken = urlParams.get('nfc');
            const timestamp = urlParams.get('t');

            if (!nfcToken || !timestamp) {
                return this.handleUnauthorizedAccess('no_token');
            }

            // 2. Vérifier l'expiration du token (5 minutes)
            const tokenAge = (Date.now() - parseInt(timestamp)) / 60000;
            if (tokenAge > this.TOKEN_VALIDITY_MINUTES) {
                return this.handleUnauthorizedAccess('token_expired');
            }

            // 3. Vérifier le token dans Supabase
            const { data: tokenRecord, error } = await this.supabase
                .from('nfc_tokens')
                .select('*')
                .eq('token', nfcToken)
                .eq('is_used', false)
                .single();

            if (error || !tokenRecord) {
                return this.handleUnauthorizedAccess('invalid_token');
            }

            // 4. Vérifier si le token a expiré (double vérification serveur)
            const tokenCreatedAt = new Date(tokenRecord.created_at);
            const serverTokenAge = (Date.now() - tokenCreatedAt.getTime()) / 60000;
            
            if (serverTokenAge > this.TOKEN_VALIDITY_MINUTES) {
                return this.handleUnauthorizedAccess('token_expired_server');
            }

            // 5. Marquer le token comme utilisé
            await this.supabase
                .from('nfc_tokens')
                .update({ 
                    is_used: true,
                    used_at: new Date().toISOString()
                })
                .eq('token', nfcToken);

            // 6. Créer une session locale (valide jusqu'à minuit)
            const sessionData = {
                token: nfcToken,
                validUntil: this.getEndOfDay(),
                timestamp: Date.now()
            };
            
            localStorage.setItem('vtt_nfc_session', JSON.stringify(sessionData));

            // 7. Nettoyer l'URL (enlever le token)
            const cleanUrl = window.location.pathname;
            window.history.replaceState({}, document.title, cleanUrl);

            return { authorized: true, session: sessionData };

        } catch (err) {
            console.error('Check access error:', err);
            return this.handleUnauthorizedAccess('error');
        }
    }

    // Vérifie si une session valide existe déjà
    checkExistingSession() {
        try {
            const sessionStr = localStorage.getItem('vtt_nfc_session');
            if (!sessionStr) return false;

            const session = JSON.parse(sessionStr);
            const now = Date.now();

            // Vérifier si la session est expirée
            if (now > session.validUntil) {
                localStorage.removeItem('vtt_nfc_session');
                return false;
            }

            // Si on exige un scan quotidien, vérifier la date
            if (this.DAILY_CHECK_REQUIRED) {
                const sessionDate = new Date(session.timestamp).toDateString();
                const today = new Date().toDateString();
                
                if (sessionDate !== today) {
                    localStorage.removeItem('vtt_nfc_session');
                    return false;
                }
            }

            return true;

        } catch (err) {
            console.error('Check session error:', err);
            return false;
        }
    }

    // Retourne la fin de la journée (minuit)
    getEndOfDay() {
        const tomorrow = new Date();
        tomorrow.setHours(24, 0, 0, 0);
        return tomorrow.getTime();
    }

    // Gère l'accès non autorisé
    handleUnauthorizedAccess(reason) {
        console.warn('Unauthorized access:', reason);
        
        // Nettoyer toute session existante
        localStorage.removeItem('vtt_nfc_session');
        
        // Afficher message d'erreur
        this.showAccessDenied(reason);
        
        return { authorized: false, reason };
    }

    // Affiche l'écran d'accès refusé
    showAccessDenied(reason) {
        const messages = {
            'no_token': 'Accès refusé : Vous devez scanner le badge NFC pour accéder à cette application.',
            'token_expired': 'Accès refusé : Le token NFC a expiré. Veuillez rescanner votre badge.',
            'invalid_token': 'Accès refusé : Token NFC invalide ou déjà utilisé.',
            'token_expired_server': 'Accès refusé : Le token a expiré côté serveur.',
            'error': 'Erreur de sécurité : Impossible de vérifier l\'accès.'
        };

        const message = messages[reason] || messages['error'];

        document.body.innerHTML = `
            <!DOCTYPE html>
            <html lang="fr">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Accès Refusé - VTT</title>
                <style>
                    body {
                        margin: 0;
                        padding: 0;
                        height: 100vh;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                        background: linear-gradient(135deg, #667eea, #764ba2);
                        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    }
                    
                    .access-denied {
                        background: white;
                        padding: 50px;
                        border-radius: 20px;
                        box-shadow: 0 20px 60px rgba(0,0,0,0.3);
                        text-align: center;
                        max-width: 500px;
                        animation: shake 0.5s;
                    }
                    
                    @keyframes shake {
                        0%, 100% { transform: translateX(0); }
                        25% { transform: translateX(-10px); }
                        75% { transform: translateX(10px); }
                    }
                    
                    .icon {
                        font-size: 5rem;
                        margin-bottom: 20px;
                        filter: grayscale(1);
                    }
                    
                    h1 {
                        color: #e74c3c;
                        font-size: 2rem;
                        margin-bottom: 20px;
                    }
                    
                    p {
                        color: #666;
                        font-size: 1.1rem;
                        line-height: 1.6;
                        margin-bottom: 30px;
                    }
                    
                    .instruction {
                        background: #fff3cd;
                        border: 2px solid #ffc107;
                        border-radius: 10px;
                        padding: 20px;
                        margin-top: 30px;
                        color: #856404;
                    }
                    
                    .instruction strong {
                        display: block;
                        font-size: 1.2rem;
                        margin-bottom: 10px;
                    }
                    
                    .reason {
                        background: #f8f9fa;
                        padding: 10px;
                        border-radius: 5px;
                        font-family: monospace;
                        font-size: 0.9rem;
                        color: #6c757d;
                        margin-top: 20px;
                    }
                </style>
            </head>
            <body>
                <div class="access-denied">
                    <div class="icon">🚫</div>
                    <h1>Accès Refusé</h1>
                    <p>${message}</p>
                    
                    <div class="instruction">
                        <strong>📱 Pour accéder à VTT :</strong>
                        Scannez le badge NFC VOYEY avec votre téléphone pour obtenir un accès sécurisé.
                    </div>
                    
                    <div class="reason">
                        Raison technique : ${reason}
                    </div>
                </div>
            </body>
            </html>
        `;
    }

    // Enregistre un nouveau token NFC (appelé depuis vtt-nfc.html)
    async registerNFCToken(token, agentName = null) {
        try {
            const { data, error } = await this.supabase
                .from('nfc_tokens')
                .insert([{
                    token: token,
                    created_at: new Date().toISOString(),
                    is_used: false,
                    agent_name: agentName,
                    expires_at: new Date(Date.now() + this.TOKEN_VALIDITY_MINUTES * 60000).toISOString()
                }])
                .select()
                .single();

            if (error) {
                console.error('Register token error:', error);
                return { success: false, error };
            }

            return { success: true, data };

        } catch (err) {
            console.error('Register token error:', err);
            return { success: false, error: err };
        }
    }

    // Nettoie les vieux tokens (appelé périodiquement)
    async cleanupOldTokens() {
        try {
            const cutoffTime = new Date(Date.now() - 24 * 60 * 60000).toISOString(); // 24h
            
            const { error } = await this.supabase
                .from('nfc_tokens')
                .delete()
                .lt('created_at', cutoffTime);

            if (error) {
                console.error('Cleanup error:', error);
                return { success: false };
            }

            return { success: true };

        } catch (err) {
            console.error('Cleanup error:', err);
            return { success: false };
        }
    }

    // Vérifie si un agent a scanné son badge aujourd'hui
    async checkDailyScan(agentEmail) {
        try {
            const today = new Date().toISOString().split('T')[0];
            
            const { data, error } = await this.supabase
                .from('nfc_scans')
                .select('*')
                .eq('agent_email', agentEmail)
                .eq('scan_date', today)
                .order('scanned_at', { ascending: false })
                .limit(1);

            if (error) {
                console.error('Check daily scan error:', error);
                return { scanned: false };
            }

            return { 
                scanned: data && data.length > 0,
                lastScan: data && data.length > 0 ? data[0] : null
            };

        } catch (err) {
            console.error('Check daily scan error:', err);
            return { scanned: false };
        }
    }

    // Enregistre un scan NFC
    async recordNFCScan(agentEmail, agentName, token) {
        try {
            const { data, error } = await this.supabase
                .from('nfc_scans')
                .insert([{
                    agent_email: agentEmail,
                    agent_name: agentName,
                    token: token,
                    scan_date: new Date().toISOString().split('T')[0],
                    scanned_at: new Date().toISOString()
                }])
                .select()
                .single();

            if (error) {
                console.error('Record scan error:', error);
                return { success: false };
            }

            return { success: true, data };

        } catch (err) {
            console.error('Record scan error:', err);
            return { success: false };
        }
    }
}

// Export pour utilisation
if (typeof module !== 'undefined' && module.exports) {
    module.exports = VTTSecurityManager;
}