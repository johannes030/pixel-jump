// Englische Texte der Oberfläche, die es im Original noch nicht gab (oder
// dort anders hießen).

import { ENGLISCH } from '../kern/texte_en.js';
import { registriereTexte } from '../kern/sprache.js';

const NEU = {
  'Mischen': 'Mix',
  'Menü': 'Menu',
  'Skins': 'Skins',
  'Einstellungen': 'Settings',
  'Schilder kann man auch antippen.': 'You can also just tap a sign.',
  'T: Ton   M: Vollbild   Schilder kann man auch anklicken.': 'T: Sound   M: Fullscreen   You can also click a sign.',
  'Die Level konnten nicht geladen werden.': 'The levels could not be loaded.',
  'Export': 'Export',
  'Finger zum Laufen': 'Finger for running',
  'links': 'left',
  'rechts': 'right',
  'Wirklich alles zurücksetzen?': 'Really reset everything?',
  'Alles zurücksetzen': 'Reset everything',
  'Tutorial starten': 'Start tutorial',
  'Bitte ein PNG-Bild wählen.': 'Please pick a PNG image.',
  'Das Bild hat eine unpassende Größe.': 'The image has an unsuitable size.',
  'Geladen: {}': 'Loaded: {}',
  'Nochmal drücken: wirklich löschen?': 'Press again: really delete?',
  'Anziehen': 'Wear',
  'Aus Foto': 'From photo',
  'Kamera oder Bild': 'Camera or picture',
  'PNG laden': 'Load PNG',
  'Fertige Figur vom Gerät': 'A finished character from your device',
  'Zeichnen, Foto oder PNG': 'Draw, photo or PNG',
  'Einlösen': 'Redeem',
  'Codes aus dem Netz gehen nur über https.': 'Online codes only work over https.',
  'Entwicklermodus': 'Developer mode',
  'Suchen ...': 'Search ...',
  'Enter übernimmt. Manche Werte wirken erst nach einem Neustart der Runde.':
    'Enter applies. Some values only take effect after restarting the run.',
  'Alle Werte zurück': 'Reset all values',
  'Keine Verbindung zu GitHub. Mitgelieferte Auswahl.': 'No connection to GitHub. Showing the built-in selection.',
  'Zu viele Anfragen an GitHub. Mitgelieferte Auswahl.': 'Too many requests to GitHub. Showing the built-in selection.',
  'Nicht alles konnte geladen werden.': 'Not everything could be loaded.',
  '{} ist schon im Inventar.': '{} is already in your inventory.',
  '{} ist jetzt im Inventar!': '{} is now in your inventory!',
  'Tippen: setzen   Ziehen: schieben / Ansicht rollen   Rot: unerreichbar':
    'Tap: place   Drag: move / scroll the view   Red: unreachable',
  'Klick: setzen/ziehen  Rechts/X: löschen  Rad/W/S: rollen  A/D: Breite  P: speichern  Z: zurück':
    'Click: place/drag  Right/X: delete  Wheel/W/S: scroll  A/D: width  P: save  Z: undo',
  'ESC: zurück zum Editor': 'ESC: back to the editor',
  'Import': 'Import',
  'Entfernen': 'Remove',
  'Name der Farbe': 'Colour name',
  'Hex-Code': 'Hex code',
  'Skin öffnen': 'Open skin',
  'B/E/I Werkzeug  Z zurück  S speichern': 'B/E/I tool  Z undo  S save',
  'Foto zu Skin': 'Photo to skin',
  'Foto aufnehmen': 'Take photo',
  'Foto wählen': 'Choose photo',
  'Das Foto bleibt auf diesem Gerät.': 'The photo stays on this device.',
  'Das geht nur über https.': 'This only works over https.',
  'Lade das Erkennungs-Modell (einmalig, 26 MB) ...': 'Loading the recognition model (once, 26 MB) ...',
  'Die Erkennung ließ sich nicht laden. Bist du online? Der Maler und "PNG laden" gehen trotzdem.':
    'Recognition could not be loaded. Are you online? The painter and "Load PNG" still work.',
  'Bei der Erkennung ging etwas schief.': 'Something went wrong during recognition.',
  'Lege den Finger auf die linke Seite und zieh zur Seite: So läufst du. Hol beide Sterne.':
    'Put your finger on the left side and drag sideways to run. Get both stars.',
  'Tippe rechts, um zu springen. Spring auf die Plattform mit der Fahne.':
    'Tap on the right to jump. Jump onto the platform with the flag.',
  'Im Startmenü springst du gegen Schilder. Berühre das linke (Start).':
    'In the start menu you jump against signs. Touch the left one (Start).',
  'Start beginnt das Spiel. Du kannst Schilder auch antippen oder anklicken. Im Tutorial passiert dabei nichts.':
    'Start begins the game. You can also tap or click signs. In the tutorial nothing happens.',
  'Das Menü hat Reiter. Tippe auf "Level-Modus".': 'The menu has tabs. Tap "Level mode".',
  'Öffne den Reiter "2 Spieler".': 'Open the "2 Players" tab.',
  'Zu zweit an einer Tastatur oder über das Netz.': 'Two players on one keyboard or over the network.',
  'Öffne den Reiter "Community Level".': 'Open the "Community Level" tab.',
  'Öffne den Reiter "Code".': 'Open the "Code" tab.',
  'Schließe das Menü mit dem X.': 'Close the menu with the X.',
  'Das Inventar: Tippe eine Figur an und dann auf "Anziehen".': 'The inventory: tap a character, then "Wear".',
  'Tippe auf das Plus-Feld.': 'Tap the plus field.',
  'Eigene Skins: "Zeichnen" öffnet den Maler, "Aus Foto" macht aus einem Foto eine Figur, "PNG laden" holt ein fertiges Bild.':
    'Your own skins: "Draw" opens the painter, "From photo" turns a photo into a character, "Load PNG" imports a finished picture.',
  'Verlasse das Inventar mit dem X (zweimal).': 'Leave the inventory with the X.',
  'Ändere einen Wert mit den Pfeilen < und >.': 'Change a value with the arrows < and >.',
  'Ton, Design, Tasten und Sprache. Ganz unten startest du dieses Tutorial erneut. Deine alten Werte kommen gleich zurück.':
    'Sound, design, keys and language. At the bottom you can restart this tutorial. Your old values come back in a moment.',
  'Verlasse die Einstellungen mit dem X.': 'Leave the settings with the X.',
  'In einer Runde oben rechts: Pause. Dort kannst du neu starten, den Ton abschalten und die Seiten für die Finger tauschen.':
    'During a run, top right: pause. There you can restart, mute the sound and swap the finger sides.',
  'ESC bringt dich zurück ins Menü (im Lauf: Pause). Tippe ESC einmal kurz.':
    'ESC takes you back to the menu (in a run: pause). Press ESC once.',
  'Überspringen': 'Skip',
  'Super!': 'Great!',
  'Kein Problem, gleich nochmal!': 'No problem, try again!',
  'Wähle deine Steuerung': 'Choose your controls',
  'W/S wählen   A/D ändern   ENTER weiter': 'W/S select   A/D change   ENTER continue',
  'Zu zweit an einer Tastatur ({p1} gegen {p2}) oder über das Netz. Dort kannst du die Tasten ändern.':
    'Two players on one keyboard ({p1} against {p2}) or over the network. You can change the keys there.',
  'Geister speichern': 'Save ghosts',
  'Geister laden': 'Load ghosts',
  'Du hast noch keine Level-Geister.': 'You have no level ghosts yet.',
  '{} Geister gespeichert. Schick die Datei an deine Freunde.': '{} ghosts saved. Send the file to your friends.',
  'Geister von {} geladen: {}, davon passen {} zu deinen Leveln.':
    'Ghosts from {} loaded: {}, of which {} match your levels.',
  'Das ist keine gültige Geister-Datei.': 'This is not a valid ghosts file.'
};

// Texte aus dem Original behalten ihre Übersetzung, neue kommen dazu
registriereTexte(Object.fromEntries(Object.entries(NEU).filter(([de]) => !Object.hasOwn(ENGLISCH, de))));
