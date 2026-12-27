// ========================================================
// MULTI-LANGUAGE ENGINE (IT base / PT-BR / EN)
// Default language: 'it' (Italian). Persisted in localStorage.
// ========================================================

(function () {
  const SUPPORTED_LANGS = ['it', 'pt', 'en'];
  const STORAGE_KEY = 'sombra_mappe_lang';

  let currentLang = 'it';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && SUPPORTED_LANGS.includes(saved)) {
      currentLang = saved;
    }
  } catch (e) {}

  // Month names (1..12)
  const MONTH_NAMES_I18N = {
    it: {
      full: ['', 'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'],
      short: ['', 'Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic']
    },
    pt: {
      full: ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'],
      short: ['', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
    },
    en: {
      full: ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      short: ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    }
  };

  // Country display names (internal keys remain Italian uppercase for GeoJSON/filtering)
  const COUNTRY_DISPLAY_I18N = {
    'ALGERIA': { it: 'ALGERIA', pt: 'ARGÉLIA', en: 'ALGERIA' },
    'ARABIA SAUDITA': { it: 'ARABIA SAUDITA', pt: 'ARÁBIA SAUDITA', en: 'SAUDI ARABIA' },
    'ARGENTINA': { it: 'ARGENTINA', pt: 'ARGENTINA', en: 'ARGENTINA' },
    'AUSTRALIA': { it: 'AUSTRALIA', pt: 'AUSTRÁLIA', en: 'AUSTRALIA' },
    'AUSTRIA': { it: 'AUSTRIA', pt: 'ÁUSTRIA', en: 'AUSTRIA' },
    'BELGIO': { it: 'BELGIO', pt: 'BÉLGICA', en: 'BELGIUM' },
    'BRASILE': { it: 'BRASILE', pt: 'BRASIL', en: 'BRAZIL' },
    'CANADA': { it: 'CANADA', pt: 'CANADÁ', en: 'CANADA' },
    'CILE': { it: 'CILE', pt: 'CHILE', en: 'CHILE' },
    'ECUADOR': { it: 'ECUADOR', pt: 'EQUADOR', en: 'ECUADOR' },
    'EMIRATI ARABI UNITI': { it: 'EMIRATI ARABI UNITI', pt: 'EMIRADOS ÁRABES UNIDOS', en: 'UNITED ARAB EMIRATES' },
    'FINLANDIA': { it: 'FINLANDIA', pt: 'FINLÂNDIA', en: 'FINLAND' },
    'FRANCIA': { it: 'FRANCIA', pt: 'FRANÇA', en: 'FRANCE' },
    'GERMANIA': { it: 'GERMANIA', pt: 'ALEMANHA', en: 'GERMANY' },
    'GRECIA': { it: 'GRECIA', pt: 'GRÉCIA', en: 'GREECE' },
    'IRLANDA': { it: 'IRLANDA', pt: 'IRLANDA', en: 'IRELAND' },
    'ISRAELE': { it: 'ISRAELE', pt: 'ISRAEL', en: 'ISRAEL' },
    'ITALIA': { it: 'ITALIA', pt: 'ITÁLIA', en: 'ITALY' },
    'KUWAIT': { it: 'KUWAIT', pt: 'KUWAIT', en: 'KUWAIT' },
    'LUSSEMBURGO': { it: 'LUSSEMBURGO', pt: 'LUXEMBURGO', en: 'LUXEMBOURG' },
    'MESSICO': { it: 'MESSICO', pt: 'MÉXICO', en: 'MEXICO' },
    'MOZAMBICO': { it: 'MOZAMBICO', pt: 'MOÇAMBIQUE', en: 'MOZAMBIQUE' },
    'NORVEGIA': { it: 'NORVEGIA', pt: 'NORUEGA', en: 'NORWAY' },
    'NUOVA ZELANDA': { it: 'NUOVA ZELANDA', pt: 'NOVA ZELÂNDIA', en: 'NEW ZEALAND' },
    'PAESI BASSI': { it: 'PAESI BASSI', pt: 'PAÍSES BAIXOS', en: 'NETHERLANDS' },
    'PARAGUAY': { it: 'PARAGUAY', pt: 'PARAGUAI', en: 'PARAGUAY' },
    'PERU': { it: 'PERÙ', pt: 'PERU', en: 'PERU' },
    'POLONIA': { it: 'POLONIA', pt: 'POLÔNIA', en: 'POLAND' },
    'PORTOGALLO': { it: 'PORTOGALLO', pt: 'PORTUGAL', en: 'PORTUGAL' },
    'REGNO UNITO': { it: 'REGNO UNITO', pt: 'REINO UNITO', en: 'UNITED KINGDOM' },
    'SLOVACCHIA': { it: 'SLOVACCHIA', pt: 'ESLOVÁQUIA', en: 'SLOVAKIA' },
    'SPAGNA': { it: 'SPAGNA', pt: 'ESPANHA', en: 'SPAIN' },
    'STATI UNITI': { it: 'STATI UNITI', pt: 'ESTADOS UNIDOS', en: 'UNITED STATES' },
    'SUDAFRICA': { it: 'SUDAFRICA', pt: 'ÁFRICA DO SUL', en: 'SOUTH AFRICA' },
    'SVEZIA': { it: 'SVEZIA', pt: 'SUÉCIA', en: 'SWEDEN' },
    'SVIZZERA': { it: 'SVIZZERA', pt: 'SUÍÇA', en: 'SWITZERLAND' },
    'TURCHIA': { it: 'TURCHIA', pt: 'TURQUIA', en: 'TURKEY' },
    'URUGUAY': { it: 'URUGUAY', pt: 'URUGUAI', en: 'URUGUAY' },
    'COLOMBIA': { it: 'COLOMBIA', pt: 'COLÔMBIA', en: 'COLOMBIA' },
    'GIAPPONE': { it: 'GIAPPONE', pt: 'JAPÃO', en: 'JAPAN' },
    'CINA': { it: 'CINA', pt: 'CHINA', en: 'CHINA' },
    'RUSSIA': { it: 'RUSSIA', pt: 'RÚSSIA', en: 'RUSSIA' },
    'DANIMARCA': { it: 'DANIMARCA', pt: 'DINAMARCA', en: 'DENMARK' },
    'NON INDICATO': { it: 'Non indicato', pt: 'Não informado', en: 'Not specified' },
    'NON INDICATA': { it: 'Non indicata', pt: 'Não informada', en: 'Not specified' },
    'INGHILTERRA': { it: 'INGHILTERRA', pt: 'INGLATERRA', en: 'ENGLAND' }
  };

  // Dynamic keyed translations (100% parity across it / pt / en)
  const I18N = {
    it: {
      // View titles & subtitles
      'title.mappa': 'Mappe Geografiche · Provenienza Clienti',
      'sub.mappa': 'Analisi territoriale delle presenze per Stati, Regioni e Province',
      'title.clienti': 'Analisi Clienti Gruppo Sombra · Presenze e Trend',
      'title.clienti_hotel': 'Analisi Clienti Gruppo Sombra · {hotel}',
      'sub.clienti': 'Statistiche complessive Gruppo Sombra, ripartizione per struttura e andamento temporale',
      'sub.clienti_hotel': 'Analisi dettagliata presenze, provenienza regionale e trend per {hotel}',
      'title.canali': 'Canali di Prenotazione & Agenzie',
      'sub.canali': 'Analisi dettagliata Privati vs Agenzie OTA (Booking, Expedia, CVC) e quote di mercato',
      'title.database': 'Database Dati Hotel',
      'sub.database': 'Tabella completa dei record caricati dal foglio Excel attivo',
      'title.fin_sintesi': 'Analisi Finanziaria · Sintesi Ricavi & Trend',
      'sub.fin_sintesi': 'Ricavi camere (R$), ADR, LOS, confronto YoY e notti Cortesia (R$ 0,00) · Attribuzione per competenza',
      'title.fin_canali': 'Analisi Finanziaria · Canali, Categorie & Unità',
      'sub.fin_canali': 'Fatturato per macro-canale (OTA, Direct, Agenzie), categorie e singole unità',
      'title.fin_geo': 'Analisi Finanziaria · Ricavi per Geografia',
      'sub.fin_geo': 'Mercato domestico Brasile (Macro-Regioni e UF) vs Estero per ricavi e ADR',
      'title.fin_cortesie': 'Analisi Finanziaria · Registro Cortesie (R$ 0,00)',
      'sub.fin_cortesie': 'Soggiorni offerti direttamente dalla struttura (esclusi da ADR e LOS commerciali)',
      'title.strumenti': 'Strumenti & Personalizzazione Mappe',
      'sub.strumenti': 'Configurazione colori, sfondi cartografici, visualizzazione confini ed etichette',
      'title.passwords': 'Gestione Credenziali & Password Utenti',
      'sub.passwords': "Pannello di controllo riservato all'Amministratore per assegnare, visualizzare e gestire le password degli utenti",
      // Common labels & filters
      'all_structures': 'Gruppo Sombra (Tutte le 4 Strutture)',
      'all_structures_short': 'Gruppo Sombra (Tutte)',
      'all_with_rev': 'Tutte (Dati R$)',
      'all_years': 'Tutti gli Anni',
      'year_prefix': 'Anno {year}',
      'all_months': 'Tutti i Mesi',
      'month_label': 'Mese {m}',
      'all_regions': 'Tutte le Regioni',
      'all_countries_world': '🌐 Tutti gli Stati (Mappa Mondo)',
      'optgroup_data_countries': '── Stati presenti nei dati Hotel ──',
      'optgroup_other_countries': '── Altri Stati ──',
      'not_specified': 'Non indicato',
      'not_specified_upper': 'NON SPECIFICATO',
      'guests': 'Ospiti',
      'guests_lower': 'ospiti',
      'hotel_guests': 'Ospiti Hotel',
      'share': 'Quota',
      'rows_in_period': 'Righe nel periodo',
      'world': 'MONDO',
      'all_period': 'Tutto il Periodo',
      'all_years_month': '{month} (Tutti gli anni)',
      'period_full_year': "Tutto l'Anno (Gen–Dic)",
      'period_ytd11': 'YTD Gen–Nov (come PDF)',
      'period_gen_dic': 'Gen–Dic',
      'period_ytd_short': 'YTD Gen–Nov',
      'structure_label': 'Struttura:',
      'geo_filter_active': '🌐 Filtro mappa: {parts}',
      'areas_with_guests': '{n} aree con ospiti',
      'guests_per_area': 'ospiti / area',
      'summary_world': '🌍 Provenienza Ospiti per Stato (Mondo)',
      'summary_provinces': 'Provenienza Province ({country})',
      'summary_regions': 'Provenienza Regioni ({country})',
      'total_guests_scope': '{n} Ospiti ({scope} · 100%)',
      'no_data_filter': 'Nessun dato per il filtro attivo',
      'metric_clients': '👥 {m} (Numero Ospiti)',
      'metric_bookings': '🛏️ {m} (Prenotazioni)',
      'metric_nights': '🌙 {m} (Pernottamenti)',
      'metric_pct': '📊 {m} (Quota %)',
      // Clienti view
      'clienti.kpi_total_sub_group': 'Presenze complessive Gruppo Sombra',
      'clienti.kpi_total_sub_hotel': '{pct}% del totale Gruppo Sombra',
      'clienti.kpi2_group': 'Struttura Più Frequentata',
      'clienti.kpi2_hotel': 'Prima Regione / Stato',
      'clienti.kpi_top_country_pct': '{pct}% del totale presenze',
      'clienti.per_month': '/ mese',
      'clienti.c1_title_group': 'Distribuzione Ospiti per Struttura',
      'clienti.c1_sub_group': 'Quota di presenze nelle 4 Strutture del Gruppo Sombra',
      'clienti.c1_title_hotel': 'Top 10 Regioni / Stati di Provenienza',
      'clienti.c1_sub_hotel': 'Principali bacini regionali per {hotel}',
      'clienti.c3_sub_group': 'Classifica delle principali città e bacini di provenienza · Gruppo Sombra',
      'clienti.c3_sub_hotel': 'Principali città e bacini di provenienza per {hotel}',
      'clienti.monthly_series': 'Presenze Mensili',
      'clienti.exercise': 'Esercizio',
      // Canali view & modals
      'canali.direct': 'Privati',
      'canali.direct_full': 'Privati (Diretto)',
      'canali.direct_upper': 'PRIVATI (Diretto)',
      'canali.ota_agencies': 'OTA & Agenzie',
      'canali.other_agencies': 'Altre Agenzie',
      'canali.other_agencies_full': 'Altre Agenzie ({n} canali)',
      'canali.total_direct': 'TOTALE PRIVATI',
      'canali.total_ota': 'TOTALE AGENZIE (OTA)',
      'canali.pct_total': '{pct}% del totale presenze',
      'canali.guests_count': '{n} ospiti',
      'canali.active_channels': '{scope} · {period} · {n} canali attivi',
      'canali.modal_sub': 'Prospetto Canali per: {hotel} · {period}',
      'canali.no_data': 'Nessun dato di canale/provenienza trovato per i filtri selezionati.',
      'canali.group_direct': '👤 CANALE DIRETTO & PRIVATI',
      'canali.group_ota': '🏨 INTERMEDIARI & AGENZIE (OTA / TOUR OPERATOR)',
      // Database view
      'db.no_records': 'Nessun record trovato',
      'db.preview_note': "Visualizzati i primi <strong>{max}</strong> di <strong>{total}</strong> record. Usa la ricerca o l'esportazione Excel per consultare tutto, oppure",
      'db.show_all': 'Mostra tutti',
      // Finance module
      'fin.dot_yes': 'Dati monetari R$ disponibili',
      'fin.dot_no': 'Solo dati operativi (notti/ospiti, senza R$)',
      'fin.banner_single_no_rev': '<strong>{hotel}</strong>: il file <code>Dados Hotel.xlsx</code> attuale non contiene colonne monetarie (R$). I ricavi, ADR e Cortesie R$ 0 sono indicati come <strong>N/D</strong>, mentre notti, prenotazioni, ospiti, LOS, categorie e unità sono mostrati regolarmente.',
      'fin.banner_group_partial': '<strong>Nota dati monetari R$:</strong> i ricavi R$, ADR e Cortesie R$ 0 del gruppo provengono da <strong>SOMBRA FLORESTA</strong> e <strong>SOMBRA RESORT</strong> (pallino verde). <strong>{missing}</strong> non hanno ancora colonne R$ in <code>Dados Hotel.xlsx</code> e contribuiscono solo ai volumi operativi (notti/prenotazioni/ospiti).',
      'fin.no_rev_excel': 'Colonne R$ assenti in Excel',
      'fin.req_rev': 'Richiede ricavi R$',
      'fin.req_diaria': 'Richiede colonna diaria R$',
      'fin.excl_cortesia': 'Escluse Cortesie R$ 0',
      'fin.total_nights_sub': 'Notti totali ({n} prenot.)',
      'fin.paid_bookings_sub': '{n} prenotazioni paganti',
      'fin.nights_unit': 'notti',
      'fin.stays_unit': 'sogg.',
      'fin.pax_per_room': '{n} pax / camera',
      'fin.consumo_label': 'Consumo Extra (Resort)',
      'fin.consumo_sub': 'Consumi registrati nel file Excel',
      'fin.pax_label': 'Ospiti (Pax)',
      'fin.pax_total_sub': '{n} totali incl. cortesie',
      'fin.pax_period_sub': 'Ospiti registrati nel periodo',
      'fin.cort_nights_share': '{n} notti ({pct}% del tot.)',
      'fin.total_period': 'TOTALE ({period})',
      'fin.rev_label': 'Ricavi {year} (R$)',
      'fin.rev_room_label': 'Ricavi Camere (R$)',
      'fin.total_nights_label': 'Notti Totali',
      'fin.adr_paid_label': 'ADR Paganti (R$)',
      'fin.macro_ota': 'TOTALE OTA',
      'fin.macro_direct': 'TOTALE DIRECT',
      'fin.macro_agenzie': 'TOTALE AGENZIE & T.O.',
      'fin.agencies_to': 'Agenzie & T.O.',
      'fin.no_units': 'Nessuna unità trovata',
      'fin.no_cortesie': 'Nessun soggiorno Cortesia (R$ 0,00) per i filtri selezionati.',
      'fin.cort_nights_total': '{pct}% sul totale notti',
      'fin.cort_nights_label': 'Notti Cortesia (R$ 0)',
      'fin.nights_br_label': 'Notti Brasile',
      'fin.rev_br_label': 'Ricavi Brasile (R$)',
      'fin.cls_internal': 'Cortesia / Proprietà / Uso Interno',
      'fin.cls_staff': 'Staff / Manutenzione',
      'fin.cls_famtrip': 'Fam Trip / T.O.',
      'fin.login_err': 'Credenziali non corrette. Verifica username e password.',
      'fin.welcome': 'Benvenuto, {user}!',
      'fin.logout_confirm': 'Sei sicuro di voler effettuare il logout?',
      // Page Visibility (Occhio VERDE / Occhio ROSSO)
      'vis.admin_mode': 'Gestione Menu',
      'vis.preview_mode': 'Vista User attiva',
      'vis.btn_to_user': 'Vista User',
      'vis.btn_to_admin': 'Vista Admin',
      'vis.legend_green': 'Visibile',
      'vis.legend_red': 'Nascosto',
      'vis.tip_visible': 'Occhio VERDE · Visibile agli Users (clicca per nascondere)',
      'vis.tip_hidden': 'Occhio ROSSO · Nascosto agli Users (clicca per mostrare)',
      'vis.toast_visible': 'Pagina "{page}": Occhio VERDE (visibile agli Users).',
      'vis.toast_hidden': 'Pagina "{page}": Occhio ROSSO (nascosta agli Users).',
      'vis.last_page_guard': 'Almeno una pagina deve restare visibile agli Users (Occhio VERDE).',
      'vis.admin_only_alert': 'Azione riservata esclusivamente all\'ADMIN.',
      'vis.page_restricted': 'Questa pagina non è visibile per il tuo profilo.',
      // User Authorizations & Block Management
      'users.blocked_login': 'Account temporaneamente bloccato. Contatta l\'Amministratore.',
      'users.session_blocked': 'La sessione è terminata: account bloccato o rimosso dall\'Amministratore.',
      'users.status_active': 'Attivo',
      'users.status_blocked': 'Bloccato',
      'users.pwd_changed_badge': 'Modificata',
      'users.pwd_changed_tip': 'Password modificata autonomamente dall\'utente',
      'users.show_all_pwd': 'Mostra Tutte',
      'users.hide_all_pwd': 'Nascondi Tutte',
      'users.perm_full_admin': 'Accesso Completo (ADMIN)',
      'users.perm_view': 'Visione',
      'users.perm_export': 'Export',
      'users.perm_pwd': 'Cambio Pwd',
      'users.perm_create': 'Creazione',
      'users.perm_edit': 'Modifica',
      'users.perm_delete': 'Cancellazione',
      'users.perm_manage': 'Gestione Users',
      'users.no_edit_perm': 'Non sei autorizzato a modificare o ricaricare i dati (profilo sola lettura).',
      'users.no_export_perm': 'Export non autorizzato per il tuo profilo.',
      'users.no_pwd_perm': 'Il cambio password autonomo è disabilitato per il tuo account.',
      'users.block_confirm': 'Vuoi bloccare temporaneamente l\'utente "{user}"? Non potrà più accedere finché non verrà riattivato.',
      'users.unblock_confirm': 'Vuoi riattivare l\'utente "{user}"?',
      'users.blocked_toast': 'Utente "{user}" bloccato temporaneamente.',
      'users.unblocked_toast': 'Utente "{user}" riattivato.',
      'users.cannot_block_self': 'Non puoi bloccare il tuo stesso account amministratore.',
      'users.cannot_block_admin': 'L\'account admin principale non può essere bloccato.',
      'users.action_block': 'Blocca temporaneamente',
      'users.action_unblock': 'Riattiva utente',
      'nav.collapse_tip': 'Nascondi Menu (Schermo Intero)',
      'nav.expand_tip': 'Mostra Menu Esteso'
    },
    pt: {
      'title.mappa': 'Mapas Geográficos · Origem dos Clientes',
      'sub.mappa': 'Análise territorial das presenças por Países, Regiões e Estados',
      'title.clienti': 'Análise de Clientes Grupo Sombra · Presenças e Tendências',
      'title.clienti_hotel': 'Análise de Clientes Grupo Sombra · {hotel}',
      'sub.clienti': 'Estatísticas gerais do Grupo Sombra, distribuição por unidade e evolução temporal',
      'sub.clienti_hotel': 'Análise detalhada de presenças, origem regional e tendência de {hotel}',
      'title.canali': 'Canais de Reserva & Agências',
      'sub.canali': 'Análise detalhada Diretos vs Agências OTA (Booking, Expedia, CVC) e participação de mercado',
      'title.database': 'Banco de Dados dos Hotéis',
      'sub.database': 'Tabela completa dos registros carregados do arquivo Excel ativo',
      'title.fin_sintesi': 'Análise Financeira · Síntese de Receitas & Tendência',
      'sub.fin_sintesi': 'Receita de hospedagem (R$), ADR, LOS, comparativo YoY e noites Cortesia (R$ 0,00) · Regime de competência',
      'title.fin_canali': 'Análise Financeira · Canais, Categorias & Unidades',
      'sub.fin_canali': 'Faturamento por macro-canal (OTA, Direto, Agências), categorias e apartamentos',
      'title.fin_geo': 'Análise Financeira · Receitas por Geografia',
      'sub.fin_geo': 'Mercado doméstico Brasil (Macro-Regiões e UF) vs Exterior por receita e ADR',
      'title.fin_cortesie': 'Análise Financeira · Registro de Cortesias (R$ 0,00)',
      'sub.fin_cortesie': 'Estadias oferecidas diretamente pela propriedade (excluídas do ADR e LOS comerciais)',
      'title.strumenti': 'Ferramentas & Personalização de Mapas',
      'sub.strumenti': 'Configuração de cores, fundos cartográficos, bordas e rótulos',
      'title.passwords': 'Gestão de Credenciais & Senhas',
      'sub.passwords': 'Painel reservado ao Administrador para atribuir, visualizar e gerenciar senhas de usuários',
      'all_structures': 'Grupo Sombra (Todas as 4 Unidades)',
      'all_structures_short': 'Grupo Sombra (Todas)',
      'all_with_rev': 'Todas (Dados R$)',
      'all_years': 'Todos os Anos',
      'year_prefix': 'Ano {year}',
      'all_months': 'Todos os Meses',
      'month_label': 'Mês {m}',
      'all_regions': 'Todas as Regiões',
      'all_countries_world': '🌐 Todos os Países (Mapa-Múndi)',
      'optgroup_data_countries': '── Países presentes nos dados ──',
      'optgroup_other_countries': '── Outros Países ──',
      'not_specified': 'Não informado',
      'not_specified_upper': 'NÃO INFORMADO',
      'guests': 'Hóspedes',
      'guests_lower': 'hóspedes',
      'hotel_guests': 'Hóspedes',
      'share': 'Participação',
      'rows_in_period': 'Linhas no período',
      'world': 'MUNDO',
      'all_period': 'Todo o Período',
      'all_years_month': '{month} (Todos os anos)',
      'period_full_year': 'Ano Completo (Jan–Dez)',
      'period_ytd11': 'YTD Jan–Nov (igual PDF)',
      'period_gen_dic': 'Jan–Dez',
      'period_ytd_short': 'YTD Jan–Nov',
      'structure_label': 'Unidade:',
      'geo_filter_active': '🌐 Filtro do mapa: {parts}',
      'areas_with_guests': '{n} áreas com hóspedes',
      'guests_per_area': 'hóspedes / área',
      'summary_world': '🌍 Origem dos Hóspedes por País (Mundo)',
      'summary_provinces': 'Origem por Províncias ({country})',
      'summary_regions': 'Origem por Estados / Regiões ({country})',
      'total_guests_scope': '{n} Hóspedes ({scope} · 100%)',
      'no_data_filter': 'Nenhum dado para o filtro ativo',
      'metric_clients': '👥 {m} (Número de Hóspedes)',
      'metric_bookings': '🛏️ {m} (Reservas)',
      'metric_nights': '🌙 {m} (Diárias / Noites)',
      'metric_pct': '📊 {m} (Participação %)',
      'clienti.kpi_total_sub_group': 'Presenças totais do Grupo Sombra',
      'clienti.kpi_total_sub_hotel': '{pct}% do total do Grupo Sombra',
      'clienti.kpi2_group': 'Unidade Mais Frequentada',
      'clienti.kpi2_hotel': 'Principal Estado / Região',
      'clienti.kpi_top_country_pct': '{pct}% do total de presenças',
      'clienti.per_month': '/ mês',
      'clienti.c1_title_group': 'Distribuição de Hóspedes por Unidade',
      'clienti.c1_sub_group': 'Participação de presenças nas 4 Unidades do Grupo Sombra',
      'clienti.c1_title_hotel': 'Top 10 Estados / Regiões de Origem',
      'clienti.c1_sub_hotel': 'Principais origens regionais de {hotel}',
      'clienti.c3_sub_group': 'Ranking das principais cidades de origem · Grupo Sombra',
      'clienti.c3_sub_hotel': 'Principais cidades de origem de {hotel}',
      'clienti.monthly_series': 'Presenças Mensais',
      'clienti.exercise': 'Exercício',
      'canali.direct': 'Diretos',
      'canali.direct_full': 'Diretos (Particulares)',
      'canali.direct_upper': 'DIRETOS (Particular)',
      'canali.ota_agencies': 'OTA & Agências',
      'canali.other_agencies': 'Outras Agências',
      'canali.other_agencies_full': 'Outras Agências ({n} canais)',
      'canali.total_direct': 'TOTAL DIRETOS',
      'canali.total_ota': 'TOTAL AGÊNCIAS (OTA)',
      'canali.pct_total': '{pct}% do total de presenças',
      'canali.guests_count': '{n} hóspedes',
      'canali.active_channels': '{scope} · {period} · {n} canais ativos',
      'canali.modal_sub': 'Resumo de Canais para: {hotel} · {period}',
      'canali.no_data': 'Nenhum dado de canal encontrado para os filtros selecionados.',
      'canali.group_direct': '👤 CANAL DIRETO & PARTICULARES',
      'canali.group_ota': '🏨 INTERMEDIÁRIOS & AGÊNCIAS (OTA / OPERADORAS)',
      'db.no_records': 'Nenhum registro encontrado',
      'db.preview_note': 'Exibindo os primeiros <strong>{max}</strong> de <strong>{total}</strong> registros. Use a busca ou exportação Excel para ver tudo, ou',
      'db.show_all': 'Mostrar todos',
      'fin.dot_yes': 'Dados monetários R$ disponíveis',
      'fin.dot_no': 'Apenas dados operacionais (noites/hóspedes, sem R$)',
      'fin.banner_single_no_rev': '<strong>{hotel}</strong>: o arquivo <code>Dados Hotel.xlsx</code> atual não contém colunas monetárias (R$). Receitas, ADR e Cortesias R$ 0 aparecem como <strong>N/D</strong>, enquanto noites, reservas, hóspedes, LOS, categorias e unidades são exibidos normalmente.',
      'fin.banner_group_partial': '<strong>Nota sobre dados monetários R$:</strong> as receitas em R$, ADR e Cortesias R$ 0 do grupo vêm de <strong>SOMBRA FLORESTA</strong> e <strong>SOMBRA RESORT</strong> (ponto verde). <strong>{missing}</strong> ainda não possuem colunas R$ em <code>Dados Hotel.xlsx</code> e entram apenas nos volumes operacionais.',
      'fin.no_rev_excel': 'Colunas R$ ausentes no Excel',
      'fin.req_rev': 'Requer receita em R$',
      'fin.req_diaria': 'Requer coluna de diária R$',
      'fin.excl_cortesia': 'Excl. Cortesias R$ 0',
      'fin.total_nights_sub': 'Noites totais ({n} reservas)',
      'fin.paid_bookings_sub': '{n} reservas pagantes',
      'fin.nights_unit': 'noites',
      'fin.stays_unit': 'est.',
      'fin.pax_per_room': '{n} pax / apto',
      'fin.consumo_label': 'Consumo Extra (Resort)',
      'fin.consumo_sub': 'Consumos registrados no Excel',
      'fin.pax_label': 'Hóspedes (Pax)',
      'fin.pax_total_sub': '{n} totais incl. cortesias',
      'fin.pax_period_sub': 'Hóspedes registrados no período',
      'fin.cort_nights_share': '{n} noites ({pct}% do total)',
      'fin.total_period': 'TOTAL ({period})',
      'fin.rev_label': 'Receita {year} (R$)',
      'fin.rev_room_label': 'Receita Hospedagem (R$)',
      'fin.total_nights_label': 'Noites Totais',
      'fin.adr_paid_label': 'ADR Pagantes (R$)',
      'fin.macro_ota': 'TOTAL OTA',
      'fin.macro_direct': 'TOTAL DIRETO',
      'fin.macro_agenzie': 'TOTAL AGÊNCIAS & T.O.',
      'fin.agencies_to': 'Agências & T.O.',
      'fin.no_units': 'Nenhuma unidade encontrada',
      'fin.no_cortesie': 'Nenhuma estadia Cortesia (R$ 0,00) para os filtros selecionados.',
      'fin.cort_nights_total': '{pct}% do total de noites',
      'fin.cort_nights_label': 'Noites Cortesia (R$ 0)',
      'fin.nights_br_label': 'Noites Brasil',
      'fin.rev_br_label': 'Receita Brasil (R$)',
      'fin.cls_internal': 'Cortesia / Propriedade / Uso Interno',
      'fin.cls_staff': 'Equipe / Manutenção',
      'fin.cls_famtrip': 'Fam Trip / Operadora',
      'fin.login_err': 'Credenciais incorretas. Verifique usuário e senha.',
      'fin.welcome': 'Bem-vindo, {user}!',
      'fin.logout_confirm': 'Tem certeza de que deseja sair?',
      'vis.admin_mode': 'Gestão do Menu',
      'vis.preview_mode': 'Visão Usuário ativa',
      'vis.btn_to_user': 'Visão Usuário',
      'vis.btn_to_admin': 'Visão Admin',
      'vis.legend_green': 'Visível',
      'vis.legend_red': 'Oculto',
      'vis.tip_visible': 'Olho VERDE · Visível aos Usuários (clique para ocultar)',
      'vis.tip_hidden': 'Olho VERMELHO · Oculto aos Usuários (clique para exibir)',
      'vis.toast_visible': 'Página "{page}": Olho VERDE (visível aos Usuários).',
      'vis.toast_hidden': 'Página "{page}": Olho VERMELHO (oculta aos Usuários).',
      'vis.last_page_guard': 'Pelo menos uma página deve permanecer visível aos Usuários (Olho VERDE).',
      'vis.admin_only_alert': 'Ação reservada exclusivamente ao ADMIN.',
      'vis.page_restricted': 'Esta página não está visível para o seu perfil.',
      'users.blocked_login': 'Conta temporariamente bloqueada. Entre em contato com o Administrador.',
      'users.session_blocked': 'Sessão encerrada: conta bloqueada ou removida pelo Administrador.',
      'users.status_active': 'Ativo',
      'users.status_blocked': 'Bloqueado',
      'users.pwd_changed_badge': 'Alterada',
      'users.pwd_changed_tip': 'Senha alterada pelo próprio usuário',
      'users.show_all_pwd': 'Mostrar Todas',
      'users.hide_all_pwd': 'Ocultar Todas',
      'users.perm_full_admin': 'Acesso Completo (ADMIN)',
      'users.perm_view': 'Visualização',
      'users.perm_export': 'Exportação',
      'users.perm_pwd': 'Alterar Senha',
      'users.perm_create': 'Criação',
      'users.perm_edit': 'Edição',
      'users.perm_delete': 'Exclusão',
      'users.perm_manage': 'Gestão de Usuários',
      'users.no_edit_perm': 'Você não tem permissão para alterar ou recarregar dados (somente leitura).',
      'users.no_export_perm': 'Exportação não autorizada para o seu perfil.',
      'users.no_pwd_perm': 'A alteração de senha está desabilitada para a sua conta.',
      'users.block_confirm': 'Deseja bloquear temporariamente o usuário "{user}"? Ele não poderá acessar até ser reativado.',
      'users.unblock_confirm': 'Deseja reativar o usuário "{user}"?',
      'users.blocked_toast': 'Usuário "{user}" bloqueado temporariamente.',
      'users.unblocked_toast': 'Usuário "{user}" reativado.',
      'users.cannot_block_self': 'Você não pode bloquear sua própria conta de administrador.',
      'users.cannot_block_admin': 'A conta admin principal não pode ser bloqueada.',
      'users.action_block': 'Bloquear temporariamente',
      'users.action_unblock': 'Reativar usuário',
      'nav.collapse_tip': 'Recolher Menu (Tela Cheia)',
      'nav.expand_tip': 'Mostrar Menu Expandido'
    },
    en: {
      'title.mappa': 'Geographic Maps · Guest Origin',
      'sub.mappa': 'Territorial analysis of guest stays by Country, Region and Province',
      'title.clienti': 'Gruppo Sombra Guest Analysis · Stays & Trends',
      'title.clienti_hotel': 'Gruppo Sombra Guest Analysis · {hotel}',
      'sub.clienti': 'Overall Gruppo Sombra statistics, breakdown by property and monthly trend',
      'sub.clienti_hotel': 'Detailed stays, regional origin and trend analysis for {hotel}',
      'title.canali': 'Booking Channels & Agencies',
      'sub.canali': 'Detailed Direct vs OTA Agencies (Booking, Expedia, CVC) and market share',
      'title.database': 'Hotel Database',
      'sub.database': 'Complete table of records loaded from the active Excel workbook',
      'title.fin_sintesi': 'Financial Analysis · Revenue Summary & Trend',
      'sub.fin_sintesi': 'Room revenue (R$), ADR, LOS, YoY comparison and Courtesy nights (R$ 0.00) · Accrual basis',
      'title.fin_canali': 'Financial Analysis · Channels, Categories & Units',
      'sub.fin_canali': 'Revenue by macro-channel (OTA, Direct, Agencies), categories and individual units',
      'title.fin_geo': 'Financial Analysis · Revenue by Geography',
      'sub.fin_geo': 'Domestic Brazil market (Macro-Regions & States) vs International by revenue and ADR',
      'title.fin_cortesie': 'Financial Analysis · Courtesy Register (R$ 0.00)',
      'sub.fin_cortesie': 'Complimentary stays offered directly by the property (excluded from commercial ADR/LOS)',
      'title.strumenti': 'Tools & Map Customization',
      'sub.strumenti': 'Configure colors, basemaps, borders and label display',
      'title.passwords': 'User Credentials & Password Management',
      'sub.passwords': 'Admin-only panel to assign, view and manage user passwords',
      'all_structures': 'Gruppo Sombra (All 4 Properties)',
      'all_structures_short': 'Gruppo Sombra (All)',
      'all_with_rev': 'All (R$ Data)',
      'all_years': 'All Years',
      'year_prefix': 'Year {year}',
      'all_months': 'All Months',
      'month_label': 'Month {m}',
      'all_regions': 'All Regions',
      'all_countries_world': '🌐 All Countries (World Map)',
      'optgroup_data_countries': '── Countries in Hotel Data ──',
      'optgroup_other_countries': '── Other Countries ──',
      'not_specified': 'Not specified',
      'not_specified_upper': 'NOT SPECIFIED',
      'guests': 'Guests',
      'guests_lower': 'guests',
      'hotel_guests': 'Hotel Guests',
      'share': 'Share',
      'rows_in_period': 'Rows in period',
      'world': 'WORLD',
      'all_period': 'All Periods',
      'all_years_month': '{month} (All years)',
      'period_full_year': 'Full Year (Jan–Dec)',
      'period_ytd11': 'YTD Jan–Nov (as PDF)',
      'period_gen_dic': 'Jan–Dec',
      'period_ytd_short': 'YTD Jan–Nov',
      'structure_label': 'Property:',
      'geo_filter_active': '🌐 Map filter: {parts}',
      'areas_with_guests': '{n} areas with guests',
      'guests_per_area': 'guests / area',
      'summary_world': '🌍 Guest Origin by Country (World)',
      'summary_provinces': 'Origin by Province ({country})',
      'summary_regions': 'Origin by State / Region ({country})',
      'total_guests_scope': '{n} Guests ({scope} · 100%)',
      'no_data_filter': 'No data for the active filter',
      'metric_clients': '👥 {m} (Guest Count)',
      'metric_bookings': '🛏️ {m} (Bookings)',
      'metric_nights': '🌙 {m} (Room Nights)',
      'metric_pct': '📊 {m} (Share %)',
      'clienti.kpi_total_sub_group': 'Total Gruppo Sombra guests',
      'clienti.kpi_total_sub_hotel': '{pct}% of Gruppo Sombra total',
      'clienti.kpi2_group': 'Most Visited Property',
      'clienti.kpi2_hotel': 'Top State / Region',
      'clienti.kpi_top_country_pct': '{pct}% of total stays',
      'clienti.per_month': '/ month',
      'clienti.c1_title_group': 'Guest Distribution by Property',
      'clienti.c1_sub_group': 'Share of stays across the 4 Gruppo Sombra properties',
      'clienti.c1_title_hotel': 'Top 10 Origin States / Regions',
      'clienti.c1_sub_hotel': 'Main regional source markets for {hotel}',
      'clienti.c3_sub_group': 'Ranking of top source cities · Gruppo Sombra',
      'clienti.c3_sub_hotel': 'Top source cities for {hotel}',
      'clienti.monthly_series': 'Monthly Guests',
      'clienti.exercise': 'Period',
      'canali.direct': 'Direct',
      'canali.direct_full': 'Direct (Private)',
      'canali.direct_upper': 'DIRECT (Private)',
      'canali.ota_agencies': 'OTA & Agencies',
      'canali.other_agencies': 'Other Agencies',
      'canali.other_agencies_full': 'Other Agencies ({n} channels)',
      'canali.total_direct': 'TOTAL DIRECT',
      'canali.total_ota': 'TOTAL AGENCIES (OTA)',
      'canali.pct_total': '{pct}% of total stays',
      'canali.guests_count': '{n} guests',
      'canali.active_channels': '{scope} · {period} · {n} active channels',
      'canali.modal_sub': 'Channel breakdown for: {hotel} · {period}',
      'canali.no_data': 'No channel data found for the selected filters.',
      'canali.group_direct': '👤 DIRECT & PRIVATE CHANNEL',
      'canali.group_ota': '🏨 INTERMEDIARIES & AGENCIES (OTA / T.O.)',
      'db.no_records': 'No records found',
      'db.preview_note': 'Showing the first <strong>{max}</strong> of <strong>{total}</strong> records. Use search or Excel export for the full dataset, or',
      'db.show_all': 'Show all',
      'fin.dot_yes': 'R$ monetary data available',
      'fin.dot_no': 'Operational data only (nights/guests, no R$)',
      'fin.banner_single_no_rev': '<strong>{hotel}</strong>: the current <code>Dados Hotel.xlsx</code> file has no monetary (R$) columns. Revenue, ADR and R$ 0 Courtesy stays are shown as <strong>N/D</strong>, while nights, bookings, guests, LOS, categories and units are displayed normally.',
      'fin.banner_group_partial': '<strong>R$ monetary data note:</strong> group R$ revenue, ADR and R$ 0 Courtesy stays come from <strong>SOMBRA FLORESTA</strong> and <strong>SOMBRA RESORT</strong> (green dot). <strong>{missing}</strong> do not yet have R$ columns in <code>Dados Hotel.xlsx</code> and contribute only to operational volumes.',
      'fin.no_rev_excel': 'No R$ columns in Excel',
      'fin.req_rev': 'Requires R$ revenue',
      'fin.req_diaria': 'Requires R$ rate column',
      'fin.excl_cortesia': 'Excl. R$ 0 Courtesy',
      'fin.total_nights_sub': 'Total nights ({n} bookings)',
      'fin.paid_bookings_sub': '{n} paid bookings',
      'fin.nights_unit': 'nights',
      'fin.stays_unit': 'stays',
      'fin.pax_per_room': '{n} pax / room',
      'fin.consumo_label': 'Extra Consumption (Resort)',
      'fin.consumo_sub': 'Extras recorded in Excel file',
      'fin.pax_label': 'Guests (Pax)',
      'fin.pax_total_sub': '{n} total incl. courtesy',
      'fin.pax_period_sub': 'Guests recorded in period',
      'fin.cort_nights_share': '{n} nights ({pct}% of total)',
      'fin.total_period': 'TOTAL ({period})',
      'fin.rev_label': 'Revenue {year} (R$)',
      'fin.rev_room_label': 'Room Revenue (R$)',
      'fin.total_nights_label': 'Total Nights',
      'fin.adr_paid_label': 'Paid ADR (R$)',
      'fin.macro_ota': 'TOTAL OTA',
      'fin.macro_direct': 'TOTAL DIRECT',
      'fin.macro_agenzie': 'TOTAL AGENCIES & T.O.',
      'fin.agencies_to': 'Agencies & T.O.',
      'fin.no_units': 'No units found',
      'fin.no_cortesie': 'No Courtesy (R$ 0.00) stays for the selected filters.',
      'fin.cort_nights_total': '{pct}% of total nights',
      'fin.cort_nights_label': 'Courtesy Nights (R$ 0)',
      'fin.nights_br_label': 'Brazil Nights',
      'fin.rev_br_label': 'Brazil Revenue (R$)',
      'fin.cls_internal': 'Courtesy / Owner / Internal Use',
      'fin.cls_staff': 'Staff / Maintenance',
      'fin.cls_famtrip': 'Fam Trip / T.O.',
      'fin.login_err': 'Incorrect credentials. Please check username and password.',
      'fin.welcome': 'Welcome, {user}!',
      'fin.logout_confirm': 'Are you sure you want to log out?',
      'vis.admin_mode': 'Menu Visibility',
      'vis.preview_mode': 'User View active',
      'vis.btn_to_user': 'User View',
      'vis.btn_to_admin': 'Admin View',
      'vis.legend_green': 'Visible',
      'vis.legend_red': 'Hidden',
      'vis.tip_visible': 'GREEN Eye · Visible to Users (click to hide)',
      'vis.tip_hidden': 'RED Eye · Hidden from Users (click to show)',
      'vis.toast_visible': 'Page "{page}": GREEN Eye (visible to Users).',
      'vis.toast_hidden': 'Page "{page}": RED Eye (hidden from Users).',
      'vis.last_page_guard': 'At least one page must remain visible to Users (GREEN Eye).',
      'vis.admin_only_alert': 'Action reserved strictly for ADMIN.',
      'vis.page_restricted': 'This page is not visible for your profile.',
      'users.blocked_login': 'Account temporarily blocked. Please contact the Administrator.',
      'users.session_blocked': 'Session ended: account blocked or removed by the Administrator.',
      'users.status_active': 'Active',
      'users.status_blocked': 'Blocked',
      'users.pwd_changed_badge': 'Changed',
      'users.pwd_changed_tip': 'Password changed by the user',
      'users.show_all_pwd': 'Show All',
      'users.hide_all_pwd': 'Hide All',
      'users.perm_full_admin': 'Full Access (ADMIN)',
      'users.perm_view': 'View',
      'users.perm_export': 'Export',
      'users.perm_pwd': 'Change Pwd',
      'users.perm_create': 'Create',
      'users.perm_edit': 'Edit',
      'users.perm_delete': 'Delete',
      'users.perm_manage': 'Manage Users',
      'users.no_edit_perm': 'You are not authorized to modify or reload data (read-only profile).',
      'users.no_export_perm': 'Export is not authorized for your profile.',
      'users.no_pwd_perm': 'Self-service password change is disabled for your account.',
      'users.block_confirm': 'Temporarily block user "{user}"? They will not be able to sign in until reactivated.',
      'users.unblock_confirm': 'Reactivate user "{user}"?',
      'users.blocked_toast': 'User "{user}" temporarily blocked.',
      'users.unblocked_toast': 'User "{user}" reactivated.',
      'users.cannot_block_self': 'You cannot block your own administrator account.',
      'users.cannot_block_admin': 'The primary admin account cannot be blocked.',
      'users.action_block': 'Block temporarily',
      'users.action_unblock': 'Reactivate user',
      'nav.collapse_tip': 'Hide Menu (Full Screen)',
      'nav.expand_tip': 'Show Expanded Menu'
    }
  };

  // Exact Italian static UI strings -> { pt, en }
  const STATIC_TEXT_MAP = {
    // Login
    'Accesso Riservato Suite': { pt: 'Acesso Restrito à Suíte', en: 'Restricted Suite Access' },
    'Inserisci le tue credenziali per accedere alla Dashboard Mappe': { pt: 'Insira suas credenciais para acessar o Dashboard de Mapas', en: 'Enter your credentials to access the Maps Dashboard' },
    'Username (ID Utente)': { pt: 'Usuário (ID de Acesso)', en: 'Username (User ID)' },
    'Credenziali non corrette. Verifica username e password.': { pt: 'Credenciais incorretas. Verifique usuário e senha.', en: 'Incorrect credentials. Check username and password.' },
    'Accedi alla Suite': { pt: 'Entrar na Suíte', en: 'Sign In' },
    // Sidebar
    'MAPPE & TERRITORIO': { pt: 'MAPAS & TERRITÓRIO', en: 'MAPS & TERRITORY' },
    'Mappe Geografiche': { pt: 'Mapas Geográficos', en: 'Geographic Maps' },
    'ANALISI & REPORT': { pt: 'ANÁLISE & RELATÓRIOS', en: 'ANALYSIS & REPORTS' },
    'Analisi Clienti Gruppo Sombra': { pt: 'Análise de Clientes Grupo Sombra', en: 'Gruppo Sombra Guest Analysis' },
    'Canali & Agenzie': { pt: 'Canais & Agências', en: 'Channels & Agencies' },
    'Database & Dati': { pt: 'Banco de Dados', en: 'Database & Data' },
    'ANALISI FINANZIARIA': { pt: 'ANÁLISE FINANCEIRA', en: 'FINANCIAL ANALYSIS' },
    'Sintesi Ricavi & Trend': { pt: 'Síntese de Receitas & Tendência', en: 'Revenue Summary & Trend' },
    'Canali, Categorie & Unità': { pt: 'Canais, Categorias & Unidades', en: 'Channels, Categories & Units' },
    'Ricavi per Geografia': { pt: 'Receitas por Geografia', en: 'Revenue by Geography' },
    'Registro Cortesie (R$ 0)': { pt: 'Registro de Cortesias (R$ 0)', en: 'Courtesy Register (R$ 0)' },
    'STRUMENTI & SISTEMA': { pt: 'FERRAMENTAS & SISTEMA', en: 'TOOLS & SYSTEM' },
    'Strumenti & Condivisione': { pt: 'Ferramentas & Compartilhamento', en: 'Tools & Sharing' },
    'AMMINISTRAZIONE': { pt: 'ADMINISTRAÇÃO', en: 'ADMINISTRATION' },
    'Gestione Password': { pt: 'Gestão de Senhas', en: 'Password Management' },
    'Cambia Password': { pt: 'Alterar Senha', en: 'Change Password' },
    'Logout': { pt: 'Sair', en: 'Log Out' },
    'Riduci Menu': { pt: 'Recolher Menu', en: 'Hide Menu' },
    'Connesso': { pt: 'Conectado', en: 'Connected' },
    // Top bar & Map controls
    'Canali Prenotazione': { pt: 'Canais de Reserva', en: 'Booking Channels' },
    'Ricarica Excel': { pt: 'Recarregar Excel', en: 'Reload Excel' },
    'Salva PNG': { pt: 'Salvar PNG', en: 'Save PNG' },
    'Hotel / Struttura': { pt: 'Hotel / Unidade', en: 'Hotel / Property' },
    'Nord-Est Brasile': { pt: 'Nordeste do Brasil', en: 'Northeast Brazil' },
    'Gruppo Sombra (Tutte le 4 Strutture)': { pt: 'Grupo Sombra (Todas as 4 Unidades)', en: 'Gruppo Sombra (All 4 Properties)' },
    '📅 Periodo Hotel': { pt: '📅 Período do Hotel', en: '📅 Hotel Period' },
    'Filtro Temporale': { pt: 'Filtro Temporal', en: 'Time Filter' },
    'Anno': { pt: 'Ano', en: 'Year' },
    'Tutti gli Anni': { pt: 'Todos os Anos', en: 'All Years' },
    'Mese': { pt: 'Mês', en: 'Month' },
    'Tutti i Mesi': { pt: 'Todos os Meses', en: 'All Months' },
    'Visione Mappa': { pt: 'Visão do Mapa', en: 'Map View' },
    'Livello': { pt: 'Nível', en: 'Level' },
    'Stati (Mondo)': { pt: 'Países (Mundo)', en: 'Countries (World)' },
    'Regioni': { pt: 'Estados / Regiões', en: 'Regions / States' },
    'Province': { pt: 'Províncias', en: 'Provinces' },
    'Stato da Esaminare': { pt: 'País a Analisar', en: 'Country to Inspect' },
    '🌐 Reset Mondo': { pt: '🌐 Ver Mundo', en: '🌐 World Reset' },
    'Seleziona Stato (o clicca sulla mappa)': { pt: 'Selecione o País (ou clique no mapa)', en: 'Select Country (or click on map)' },
    '🌐 Tutti gli Stati (Mappa Mondo)': { pt: '🌐 Todos os Países (Mapa-Múndi)', en: '🌐 All Countries (World Map)' },
    'Regione Specifica': { pt: 'Região Específica', en: 'Specific Region' },
    'Tutte le Regioni': { pt: 'Todas as Regiões', en: 'All Regions' },
    'Metrica / Indicatore': { pt: 'Métrica / Indicador', en: 'Metric / Indicator' },
    'Calcolo': { pt: 'Cálculo', en: 'Calculation' },
    'Somma (Totale)': { pt: 'Soma (Total)', en: 'Sum (Total)' },
    'Media': { pt: 'Média', en: 'Average' },
    'Massimo': { pt: 'Máximo', en: 'Maximum' },
    'Minimo': { pt: 'Mínimo', en: 'Minimum' },
    'Conteggio Righe': { pt: 'Contagem de Linhas', en: 'Row Count' },
    'Totale Ospiti': { pt: 'Total de Hóspedes', en: 'Total Guests' },
    'Top Provenienza': { pt: 'Principal Origem', en: 'Top Origin' },
    'Bacini Attivi': { pt: 'Origens Ativas', en: 'Active Origins' },
    'Media per Area': { pt: 'Média por Área', en: 'Avg per Area' },
    'Totale Ospiti:': { pt: 'Total de Hóspedes:', en: 'Total Guests:' },
    // View 2: Clienti Gruppo Sombra
    'Struttura:': { pt: 'Unidade:', en: 'Property:' },
    'Totale Ospiti Registrati': { pt: 'Total de Hóspedes Registrados', en: 'Total Registered Guests' },
    'Presenze complessive nel database': { pt: 'Presenças totais no banco de dados', en: 'Total stays in database' },
    'Struttura Più Frequentata': { pt: 'Unidade Mais Frequentada', en: 'Most Visited Property' },
    'Primo Paese di Origine': { pt: 'Principal País de Origem', en: 'Top Origin Country' },
    'Media Mensile Presenze': { pt: 'Média Mensal de Presenças', en: 'Monthly Average Guests' },
    'Media ospiti per mese attivo': { pt: 'Média de hóspedes por mês ativo', en: 'Average guests per active month' },
    'Distribuzione Ospiti per Struttura': { pt: 'Distribuição de Hóspedes por Unidade', en: 'Guest Distribution by Property' },
    'Quota di presenze nelle 4 Strutture del Gruppo Sombra': { pt: 'Participação nas 4 Unidades do Grupo Sombra', en: 'Share across the 4 Gruppo Sombra properties' },
    'Trend Temporale Mensile': { pt: 'Evolução Mensal', en: 'Monthly Trend' },
    'Andamento delle presenze mese per mese': { pt: 'Evolução das presenças mês a mês', en: 'Month-by-month guest trend' },
    'Top 10 Città di Provenienza dei Clienti': { pt: 'Top 10 Cidades de Origem dos Clientes', en: 'Top 10 Guest Origin Cities' },
    'Classifica delle principali città e bacini di provenienza': { pt: 'Ranking das principais cidades de origem', en: 'Ranking of top origin cities' },
    'Città & Bacini': { pt: 'Cidades & Origens', en: 'Cities & Origins' },
    // View 3: Canali & Agenzie
    'Canale Diretto (Privati)': { pt: 'Canal Direto (Particulares)', en: 'Direct Channel (Private)' },
    'Canali OTA & Agenzie': { pt: 'Canais OTA & Agências', en: 'OTA & Agency Channels' },
    'Canale / Agenzia Principale': { pt: 'Canal / Agência Principal', en: 'Top Channel / Agency' },
    'Quote di Mercato Canali': { pt: 'Participação de Mercado dos Canais', en: 'Channel Market Share' },
    'Principali canali di prenotazione (Ospiti e Quote %)': { pt: 'Principais canais de reserva (Hóspedes e %)', en: 'Top booking channels (Guests & Share %)' },
    'Tutti i Canali': { pt: 'Todos os Canais', en: 'All Channels' },
    'Canali per Singola Struttura': { pt: 'Canais por Unidade', en: 'Channels by Property' },
    'Confronto canali di prenotazione tra le strutture': { pt: 'Comparativo de canais entre as unidades', en: 'Booking channels comparison by property' },
    'Confronto': { pt: 'Comparativo', en: 'Comparison' },
    'Prospetto Analitico Canali di Prenotazione': { pt: 'Demonstrativo Analítico de Canais', en: 'Detailed Booking Channels Table' },
    'Dettaglio con subtotali Privati, Agenzie e Totale Generale': { pt: 'Detalhe com subtotais Diretos, Agências e Total Geral', en: 'Breakdown with Direct, Agency subtotals and Grand Total' },
    'Scarica Excel': { pt: 'Baixar Excel', en: 'Download Excel' },
    'Scarica PDF': { pt: 'Baixar PDF', en: 'Download PDF' },
    'Provenienza / Canale': { pt: 'Origem / Canal', en: 'Source / Channel' },
    'Numero Ospiti': { pt: 'Número de Hóspedes', en: 'Guest Count' },
    'Quota %': { pt: 'Participação %', en: 'Share %' },
    'TOTALE GENERALE': { pt: 'TOTAL GERAL', en: 'GRAND TOTAL' },
    // View 4: Database
    'Tutti i record e le colonne caricate dal file Excel attivo': { pt: 'Todos os registros e colunas carregados do Excel ativo', en: 'All records and columns loaded from the active Excel file' },
    'Esporta Excel': { pt: 'Exportar Excel', en: 'Export Excel' },
    // Financial Views
    'Ricavi Camere': { pt: 'Receita Hospedagem', en: 'Room Revenue' },
    'Notti Paganti': { pt: 'Noites Pagantes', en: 'Paid Nights' },
    'Tariffa Media (ADR)': { pt: 'Diária Média (ADR)', en: 'Avg Daily Rate (ADR)' },
    'Escluse Cortesie R$ 0': { pt: 'Excl. Cortesias R$ 0', en: 'Excl. R$ 0 Courtesy' },
    'Durata Media (LOS)': { pt: 'Estadia Média (LOS)', en: 'Avg Length of Stay (LOS)' },
    'Consumi / Extra': { pt: 'Consumos / Extras', en: 'Extras / Consumption' },
    'Cortesie (R$ 0,00)': { pt: 'Cortesias (R$ 0,00)', en: 'Courtesy Stays (R$ 0.00)' },
    'Evoluzione Mensile Ricavi & ADR': { pt: 'Evolução Mensal de Receitas & ADR', en: 'Monthly Revenue & ADR Trend' },
    'Confronto mensile ricavi camere (R$) e tariffa media ADR paganti': { pt: 'Comparativo mensal de receitas (R$) e diária média ADR', en: 'Monthly room revenue (R$) and paid ADR comparison' },
    'Confronto Ricavi per Struttura': { pt: 'Comparativo de Receita por Unidade', en: 'Revenue Comparison by Property' },
    'Ricavi camere R$ delle strutture con dati monetari': { pt: 'Receita de hospedagem R$ das unidades com dados monetários', en: 'Room revenue (R$) for properties with monetary data' },
    'Strutture': { pt: 'Unidades', en: 'Properties' },
    'Tabella Evoluzione Mensile': { pt: 'Tabela de Evolução Mensal', en: 'Monthly Evolution Table' },
    'Ricavi camere, confronto YoY, notti paganti, ADR, LOS e notti Cortesia (R$ 0,00)': { pt: 'Receita de hospedagem, YoY, noites pagantes, ADR, LOS e noites Cortesia (R$ 0,00)', en: 'Room revenue, YoY, paid nights, ADR, LOS and Courtesy nights (R$ 0.00)' },
    'Anno Prec.': { pt: 'Ano Ant.', en: 'Prev. Year' },
    'Notti Pag.': { pt: 'Noites Pag.', en: 'Paid Nights' },
    'Prenot.': { pt: 'Reservas', en: 'Bookings' },
    'Ospiti (Pax)': { pt: 'Hóspedes (Pax)', en: 'Guests (Pax)' },
    'ADR Pag.': { pt: 'ADR Pag.', en: 'Paid ADR' },
    'Notti R$ 0': { pt: 'Noites R$ 0', en: 'R$ 0 Nights' },
    'TOTALE OTA': { pt: 'TOTAL OTA', en: 'TOTAL OTA' },
    'TOTALE DIRECT': { pt: 'TOTAL DIRETO', en: 'TOTAL DIRECT' },
    'TOTALE AGENZIE & T.O.': { pt: 'TOTAL AGÊNCIAS & T.O.', en: 'TOTAL AGENCIES & T.O.' },
    'Evoluzione Mensile per Macro-Canale': { pt: 'Evolução Mensal por Macro-Canal', en: 'Monthly Trend by Macro-Channel' },
    'Mix ricavi mensile OTA vs Direct vs Agenzie & T.O.': { pt: 'Mix mensal de receita OTA vs Direto vs Agências & T.O.', en: 'Monthly revenue mix OTA vs Direct vs Agencies & T.O.' },
    'Top Operatori per Ricavi': { pt: 'Top Operadores por Receita', en: 'Top Operators by Revenue' },
    'Principali canali e tour operator per fatturato camere': { pt: 'Principais canais e operadoras por faturamento', en: 'Main channels and tour operators by revenue' },
    'Canali di Vendita, OTA & Tour Operator': { pt: 'Canais de Venda, OTA & Operadoras', en: 'Sales Channels, OTA & Tour Operators' },
    'Dettaglio gerarchico con subtotali per macro-canale, % Mix, YoY, Notti, ADR e LOS': { pt: 'Detalhe hierárquico com subtotais por macro-canal, % Mix, YoY, Noites, ADR e LOS', en: 'Hierarchical breakdown with macro-channel subtotals, % Mix, YoY, Nights, ADR and LOS' },
    'Canale / Operatore': { pt: 'Canal / Operadora', en: 'Channel / Operator' },
    'Ricavi': { pt: 'Receita', en: 'Revenue' },
    'Pren.': { pt: 'Res.', en: 'Book.' },
    'Ricavi per Categoria Appartamento / UH': { pt: 'Receita por Categoria / UH', en: 'Revenue by Room Category' },
    'Confronto fatturato tra le categorie attive': { pt: 'Comparativo de faturamento entre categorias', en: 'Revenue comparison across active categories' },
    'Categorie': { pt: 'Categorias', en: 'Categories' },
    'Confronto Categorie': { pt: 'Comparativo de Categorias', en: 'Category Comparison' },
    'ADR, LOS, % Mix e notti Cortesia (R$ 0)': { pt: 'ADR, LOS, % Mix e noites Cortesia (R$ 0)', en: 'ADR, LOS, % Mix and Courtesy nights (R$ 0)' },
    'Categoria': { pt: 'Categoria', en: 'Category' },
    'Struttura': { pt: 'Unidade', en: 'Property' },
    'Unità': { pt: 'UHs', en: 'Units' },
    'Performance Singole Unità / Appartamenti': { pt: 'Performance por Apartamento / UH', en: 'Individual Unit Performance' },
    'Classifica per ricavi camere, % sulla categoria, ADR e notti Cortesia (R$ 0)': { pt: 'Ranking por receita, % na categoria, ADR e noites Cortesia (R$ 0)', en: 'Ranking by revenue, % of category, ADR and Courtesy nights (R$ 0)' },
    'Unità / UH': { pt: 'Unidade / UH', en: 'Unit / Room' },
    'Mercato Domestico (Brasile)': { pt: 'Mercado Doméstico (Brasil)', en: 'Domestic Market (Brazil)' },
    'Estero & Non Specificato': { pt: 'Exterior & Não Informado', en: 'International & Unspecified' },
    'Notti Brasile vs Estero': { pt: 'Noites Brasil vs Exterior', en: 'Brazil vs International Nights' },
    'Ricavi per Macro-Regione (Brasile)': { pt: 'Receita por Macro-Região (Brasil)', en: 'Revenue by Macro-Region (Brazil)' },
    'Brasile': { pt: 'Brasil', en: 'Brazil' },
    'Macro-Regioni Brasile': { pt: 'Macro-Regiões do Brasil', en: 'Brazil Macro-Regions' },
    'Quota sul mercato domestico, YoY, ADR e LOS': { pt: 'Participação no mercado doméstico, YoY, ADR e LOS', en: 'Domestic share, YoY, ADR and LOS' },
    'Macro-Regione': { pt: 'Macro-Região', en: 'Macro-Region' },
    'Notti': { pt: 'Noites', en: 'Nights' },
    'Classifica Completa Stati Brasiliani (UF) & Top Città': { pt: 'Ranking Completo dos Estados (UF) & Cidades', en: 'Complete Brazilian States (UF) & Top Cities' },
    'Ricavi camere, quota su Brasile e Totale, Δ% YoY, ADR e città principali': { pt: 'Receita, % Brasil e Total, Δ% YoY, ADR e principais cidades', en: 'Revenue, % BR & Total, Δ% YoY, ADR and top cities' },
    'Stato': { pt: 'Estado', en: 'State' },
    'Top Città nello Stato': { pt: 'Principais Cidades no Estado', en: 'Top Cities in State' },
    'Ripartizione per Nazione (Brasile & Estero)': { pt: 'Distribuição por País (Brasil & Exterior)', en: 'Breakdown by Country (Brazil & Intl)' },
    'Ricavi camere, quota % totale, confronto YoY, ADR e LOS': { pt: 'Receita, % total, comparativo YoY, ADR e LOS', en: 'Revenue, % total share, YoY, ADR and LOS' },
    'Nazione': { pt: 'País', en: 'Country' },
    'Regola Classificazione CORTESIA (R$ 0,00):': { pt: 'Regra de Classificação CORTESIA (R$ 0,00):', en: 'COURTESY Classification Rule (R$ 0.00):' },
    'Totale Soggiorni Cortesia': { pt: 'Total de Estadias Cortesia', en: 'Total Courtesy Stays' },
    'Totale Notti Cortesia': { pt: 'Total de Noites Cortesia', en: 'Total Courtesy Nights' },
    'Cortesia / Uso Interno': { pt: 'Cortesia / Uso Interno', en: 'Courtesy / Internal Use' },
    'Fam Trip & Staff': { pt: 'Fam Trip & Equipe', en: 'Fam Trip & Staff' },
    'Notti Cortesia (R$ 0) per Mese': { pt: 'Noites Cortesia (R$ 0) por Mês', en: 'Courtesy Nights (R$ 0) by Month' },
    'Distribuzione mensile dei pernottamenti offerti dalla struttura': { pt: 'Distribuição mensal das diárias oferecidas', en: 'Monthly distribution of complimentary nights' },
    'Mensile': { pt: 'Mensal', en: 'Monthly' },
    'Ripartizione per Classificazione': { pt: 'Distribuição por Classificação', en: 'Breakdown by Classification' },
    'Notti offerte per tipologia di cortesia': { pt: 'Noites oferecidas por tipo de cortesia', en: 'Complimentary nights by type' },
    'Tipologia': { pt: 'Tipo', en: 'Type' },
    'Lista completa dei soggiorni Cortesia (esclusi nomi ospiti ed email)': { pt: 'Lista completa de estadias Cortesia (sem nomes ou e-mails)', en: 'Full list of Courtesy stays (guest names & emails excluded)' },
    'Classificazione': { pt: 'Classificação', en: 'Classification' },
    'Operatore / Canale': { pt: 'Operadora / Canal', en: 'Operator / Channel' },
    // Strumenti & Password & Modals
    'Aspetto Grafico & Stile Cartografico': { pt: 'Aparência Gráfica & Estilo Cartográfico', en: 'Visual Style & Map Theme' },
    'Personalizzazione colori, gradienti e layer di sfondo della mappa': { pt: 'Personalização de cores, gradientes e mapa base', en: 'Customize colors, gradients and base map layer' },
    'Scala Colori Densità Clienti': { pt: 'Escala de Cores de Densidade', en: 'Guest Density Color Scale' },
    'Sfondo Cartografico del Mappamondo': { pt: 'Mapa Base do Mapa-Múndi', en: 'World Map Background' },
    'Etichette & Visualizzazione Territoriale': { pt: 'Rótulos & Exibição Territorial', en: 'Labels & Territorial Display' },
    'Opzioni di visualizzazione per etichette clienti e perimetri': { pt: 'Opções de exibição de rótulos e fronteiras', en: 'Options for guest labels and borders' },
    'Etichette Clienti Sempre Visibili': { pt: 'Rótulos de Clientes Sempre Visíveis', en: 'Always Show Guest Labels' },
    'Effetto "Spotlight Flou"': { pt: 'Efeito "Spotlight Blur"', en: '"Spotlight Blur" Effect' },
    'Evidenziazione Confini Regionali in Blu': { pt: 'Destacar Fronteiras Regionais em Azul', en: 'Highlight Regional Borders in Blue' },
    'Pubblicazione Web & Condivisione Online': { pt: 'Publicação Web & Compartilhamento Online', en: 'Web Publishing & Online Sharing' },
    'Web App Online & Pubblica': { pt: 'Web App Online & Pública', en: 'Online Public Web App' },
    'Apri Link Web Ufficiale': { pt: 'Abrir Link Web Oficial', en: 'Open Official Web Link' },
    'Nuovo Utente': { pt: 'Novo Usuário', en: 'New User' },
    'Ripristina Default': { pt: 'Restaurar Padrão', en: 'Reset Defaults' },
    'Ruolo': { pt: 'Função', en: 'Role' },
    'Stato': { pt: 'Status', en: 'Status' },
    'Autorizzazioni': { pt: 'Permissões', en: 'Permissions' },
    'Mostra Tutte': { pt: 'Mostrar Todas', en: 'Show All' },
    'Stato Account': { pt: 'Status da Conta', en: 'Account Status' },
    'Autorizzazioni & Diritti': { pt: 'Permissões & Direitos', en: 'Permissions & Rights' },
    'Tutti': { pt: 'Todos', en: 'All' },
    'Attivi': { pt: 'Ativos', en: 'Active' },
    'Bloccati': { pt: 'Bloqueados', en: 'Blocked' },
    'Totale Utenti': { pt: 'Total de Usuários', en: 'Total Users' },
    'Account Attivi': { pt: 'Contas Ativas', en: 'Active Accounts' },
    'Account Bloccati': { pt: 'Contas Bloqueadas', en: 'Blocked Accounts' },
    'Password Modificate': { pt: 'Senhas Alteradas', en: 'Changed Passwords' },
    'Azioni': { pt: 'Ações', en: 'Actions' },
    'Svuota Log': { pt: 'Limpar Log', en: 'Clear Logs' },
    'Data & Ora': { pt: 'Data & Hora', en: 'Date & Time' },
    'Dispositivo & Browser': { pt: 'Dispositivo & Navegador', en: 'Device & Browser' },
    'Schermo': { pt: 'Tela', en: 'Screen' },
    'Salva URL': { pt: 'Salvar URL', en: 'Save URL' },
    'Invia Test': { pt: 'Enviar Teste', en: 'Send Test' },
    'Annulla': { pt: 'Cancelar', en: 'Cancel' },
    'Salva Utente': { pt: 'Salvar Usuário', en: 'Save User' },
    'Modifica la tua Password': { pt: 'Alterar sua Senha', en: 'Change Your Password' },
    'Password Attuale': { pt: 'Senha Atual', en: 'Current Password' },
    'Nuova Password': { pt: 'Nova Senha', en: 'New Password' },
    'Conferma Nuova Password': { pt: 'Confirmar Nova Senha', en: 'Confirm New Password' },
    'Aggiorna Password': { pt: 'Atualizar Senha', en: 'Update Password' },
    'Provenienza / Canali di Prenotazione': { pt: 'Origem / Canais de Reserva', en: 'Origin / Booking Channels' },
    'Prospetto analitico Ospiti per Canale di Prenotazione': { pt: 'Resumo analítico de Hóspedes por Canal', en: 'Detailed Guests by Booking Channel' },
    'Totale Ospiti nel Periodo': { pt: 'Total de Hóspedes no Período', en: 'Total Guests in Period' },
    '👤 Canale Diretto (Privato)': { pt: '👤 Canal Direto (Particular)', en: '👤 Direct Channel (Private)' },
    '🏨 Canali OTA / Agenzie': { pt: '🏨 Canais OTA / Agências', en: '🏨 OTA / Agency Channels' },
    '💡 Dati sincronizzati con i filtri attivi (Hotel e Periodo)': { pt: '💡 Dados sincronizados com os filtros ativos (Unidade e Período)', en: '💡 Data synced with active filters (Property & Period)' },
    'Chiudi': { pt: 'Fechar', en: 'Close' },
    'Tutti i Canali di Prenotazione': { pt: 'Todos os Canais de Reserva', en: 'All Booking Channels' },
    'Distribuzione completa di tutti i canali attivi': { pt: 'Distribuição completa de todos os canais ativos', en: 'Full distribution of all active channels' },
    '💡 Passa il mouse sulle sezioni per leggere ospiti e quota %': { pt: '💡 Passe o mouse nas fatias para ver hóspedes e %', en: '💡 Hover over slices to see guests and share %' },
    'Caricamento dati...': { pt: 'Carregando dados...', en: 'Loading data...' },
    'Ho capito': { pt: 'Entendi', en: 'Got it' }
  };

  const STATIC_PLACEHOLDER_MAP = {
    'Cerca hotel, città, stato, canale...': { pt: 'Buscar hotel, cidade, estado, canal...', en: 'Search hotel, city, state, channel...' },
    'Cerca struttura, categoria, unità, canale...': { pt: 'Buscar unidade, categoria, apto, canal...', en: 'Search property, category, unit, channel...' },
    'Cerca unità, categoria, struttura...': { pt: 'Buscar unidade, categoria, hotel...', en: 'Search unit, category, property...' },
    'Cerca username...': { pt: 'Buscar usuário...', en: 'Search username...' },
    'Es. admin o user': { pt: 'Ex. admin ou user', en: 'e.g. admin or user' },
    'Es. 18 mariorossi': { pt: 'Ex. 18 mariorossi', en: 'e.g. 18 mariorossi' },
    'Filtra log...': { pt: 'Filtrar log...', en: 'Filter logs...' },
    'Inserisci la password': { pt: 'Digite a senha', en: 'Enter password' },
    'Inserisci la vecchia password': { pt: 'Digite a senha atual', en: 'Enter current password' },
    'Minimo 4 caratteri': { pt: 'Mínimo 4 caracteres', en: 'Minimum 4 characters' },
    'Ripeti la nuova password': { pt: 'Repita a nova senha', en: 'Repeat new password' }
  };

  const origTextMap = new WeakMap();

  function getLang() {
    return currentLang;
  }

  function t(key, vars) {
    const dict = I18N[currentLang] || I18N.it;
    let str = (dict && dict[key] !== undefined) ? dict[key] : (I18N.it[key] !== undefined ? I18N.it[key] : key);
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach(k => {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), vars[k]);
      });
    }
    return str;
  }

  function getMonthName(m, short) {
    const idx = parseInt(m, 10);
    if (isNaN(idx) || idx < 1 || idx > 12) return '';
    const langPack = MONTH_NAMES_I18N[currentLang] || MONTH_NAMES_I18N.it;
    return (short ? langPack.short[idx] : langPack.full[idx]) || '';
  }

  function translateCountry(name) {
    if (!name) return t('not_specified');
    const upper = String(name).trim().toUpperCase();
    const entry = COUNTRY_DISPLAY_I18N[upper];
    if (entry && entry[currentLang]) return entry[currentLang];
    return name;
  }

  function translateCortesiaClass(cls) {
    const s = String(cls || '');
    if (s.includes('Staff')) return t('fin.cls_staff');
    if (s.includes('Fam Trip')) return t('fin.cls_famtrip');
    return t('fin.cls_internal');
  }

  function updateLangButtons() {
    document.querySelectorAll('.lang-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.lang === currentLang);
    });
    if (document.documentElement) {
      document.documentElement.lang = currentLang === 'pt' ? 'pt-BR' : currentLang;
    }
  }

  function applyStaticTranslations() {
    if (typeof document === 'undefined' || !document.createTreeWalker) return;

    // 1. Walk text nodes safely (never touches icons/images/scripts/styles/code/pre)
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) continue;
      const tag = parent.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CODE' || tag === 'PRE') continue;

      if (!origTextMap.has(node)) {
        origTextMap.set(node, node.nodeValue);
      }
      const rawOrig = origTextMap.get(node);
      const trimmed = rawOrig.replace(/\s+/g, ' ').trim();
      if (!trimmed) continue;

      const entry = STATIC_TEXT_MAP[trimmed];
      if (!entry) continue;

      const translated = currentLang === 'it' ? trimmed : (entry[currentLang] || trimmed);
      const leading = (rawOrig.match(/^\s*/) || [''])[0];
      const trailing = (rawOrig.match(/\s*$/) || [''])[0];
      node.nodeValue = leading + translated + trailing;
    }

    // 2. Translate input placeholders
    document.querySelectorAll('input[placeholder]').forEach(el => {
      if (!el.dataset.i18nOrigPh) {
        el.dataset.i18nOrigPh = el.placeholder;
      }
      const orig = el.dataset.i18nOrigPh;
      const entry = STATIC_PLACEHOLDER_MAP[orig];
      if (entry) {
        el.placeholder = currentLang === 'it' ? orig : (entry[currentLang] || orig);
      }
    });

    updateLangButtons();
  }

  function setLang(lang) {
    if (!SUPPORTED_LANGS.includes(lang)) return;
    currentLang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (e) {}

    applyStaticTranslations();
    if (typeof window.updateSidebarVisibilityUI === 'function') {
      window.updateSidebarVisibilityUI();
    }

    // Refresh dynamic UI in app.js
    if (typeof setupControls === 'function' && typeof state !== 'undefined' && state.excelData && state.excelData.length > 0) {
      setupControls();
    }
    if (typeof renderAll === 'function' && typeof state !== 'undefined' && state.excelData && state.excelData.length > 0) {
      renderAll();
    }
    if (typeof switchView === 'function' && typeof state !== 'undefined' && state.activeView) {
      switchView(state.activeView);
    }

    // Refresh dynamic UI in finance.js
    if (typeof renderFinFilterBars === 'function' && typeof finState !== 'undefined' && finState.loaded) {
      renderFinFilterBars();
      renderActiveFinanceView();
    }
  }

  window.getLang = getLang;
  window.setLang = setLang;
  window.t = t;
  window.getMonthName = getMonthName;
  window.translateCountry = translateCountry;
  window.translateCortesiaClass = translateCortesiaClass;
  window.applyStaticTranslations = applyStaticTranslations;
  window.I18N_DICT = I18N;
  window.COUNTRY_DISPLAY_I18N = COUNTRY_DISPLAY_I18N;
})();
