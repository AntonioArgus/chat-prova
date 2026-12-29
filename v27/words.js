// DIZIONARIO DI PROVA (poche centinaia di parole) — si sostituisce con quello vero.
// Una parola per riga, minuscolo. Le lettere accentate vengono trattate come senza accento.
const WORDS_TEXT = `
abbraccio acqua albero aereo amico amore anello angolo animale aprile arancia argento armadio
autunno avventura azzurro bacio balcone ballo bambino banco barca basso bastone battaglia bellezza
bicchiere bilancia biscotto bosco bottiglia braccio brivido bugia buio burro caffe calcio caldo
cammino campana campo candela cane cantante capello carbone carota carta casa castello catena
cavallo cena centro cerchio chiave chiesa cielo cintura cipolla circo cittadino colazione collina
colore coltello cometa conchiglia coraggio corda corpo cortile cosa cravatta cucchiaio cucina cuore
curva dado dama danza dente deserto destino dettaglio dialogo diamante dipinto disegno dolce domani
donna dormire dottore dragone drago duello ebbrezza edicola elefante energia entrata erba errore
estate fabbrica faccia falco famiglia farfalla fatica favola febbraio felicita ferro festa fiamma
fiore fiume foglia fontana foresta formaggio fortuna fotografia fragola freccia fratello freddo
frutto fumo funghi fuoco furgone gabbiano galassia gallina gamba garofano gatto gelato gemello
genio gesto ghiaccio giacca giardino gigante ginocchio giocattolo giornale giovane girasole gioia
goccia gola gomma gonna grande granchio grano gratitudine grillo guanto guerra gufo idea immagine
incendio infanzia insalata inverno isola ladro lago lampada lana lanterna lavagna lavoro legno
lenzuolo leone lettera libreria libro limone linea lingua liquore luce luna lupo macchina madre
maestro maglia magia mano mappa mare martello maschera matita medaglia mela melodia memoria menta
meraviglia mercato mestiere metallo miele miracolo mondo montagna moneta mosaico mucca muro musica
nave nebbia negozio nemico neve nido nipote nobile notte novembre nuvola occhio oceano odore oggetto
olio ombra onda opera orario orecchio orologio orso ospite ostacolo ottobre pace padre paesaggio
pagina palazzo palla palma pane panorama pantalone paradiso parola passaggio pasta pastore patata
pazienza pecora pelle penna pensiero pepe perla persona pesce pettine piacere pianeta pianta piatto
piazza pigiama pilota pioggia pirata pittore plastica poesia polvere pomeriggio ponte porta porto
pozzo prato presente primavera principe profumo pugno quaderno quadro quartiere questione radice
ragazzo ragno rana regalo regina respiro riccio rilievo rinoceronte riso ritmo robot roccia rosa
rumore ruota sabato sabbia sacco sala salsa saltare salute sapone sasso scala scarpa scatola
scheletro schermo scherzo scintilla scoiattolo scrittore scudo scultura secchio sedia segreto
seme sentiero serpente sigaretta silenzio sirena soffitto soldato sole sorriso spada spaghetti
spalla specchio spettacolo spiaggia spugna squadra stagione stanza stella strada studente
suono sveglia tamburo tappeto tartaruga tasca tavolo tazza teatro tempesta tempo tenda terra
tesoro testa tigre timone topo torre tovaglia traguardo tramonto tranquillita treno tulipano
tuono uccello ufficio uomo uovo uragano uva vacanza valigia valle vaso vela velocita vento
verdura vetro viaggio vicino villaggio vino viola violino vita vittoria voce volpe volo zaino
zebra zucchero zucca zattera
`;
const WORDS = WORDS_TEXT.split(/\s+/).filter(w => w.length >= 3);
