'use strict';
const german={
 'Save (Ctrl+S)':'Speichern (Strg+S)','Open saved maps (Ctrl+O)':'Mindmaps öffnen (Strg+O)',
 'Open saved maps':'Mindmaps öffnen','Save changes?':'Änderungen speichern?',
 'Remove ideas?':'Ideen entfernen?', 'Draft saved':'Entwurf gespeichert',
 'Saved':'Gespeichert','Click again to edit':'Zum Bearbeiten erneut klicken',
 'Save a copy':'Kopie speichern','Saved maps':'Gespeicherte Mindmaps','Save a copy?':'Kopie speichern?',
 "Don't save":'Nicht speichern','Save this map in your browser before replacing it?':'Diese Mindmap vor dem Ersetzen im Browser speichern?',
 'Copies are stored only in this browser. Export a file before clearing site data.':'Kopien bleiben nur in diesem Browser. Exportiere eine Datei, bevor du die Websitedaten löschst.',
 'No saved maps yet.':'Noch keine gespeicherten Mindmaps.',
 'Could not save a copy. Export the map as a file first.':'Kopie konnte nicht gespeichert werden. Exportiere die Mindmap zuerst als Datei.',
 'Could not access saved maps.':'Kein Zugriff auf gespeicherte Mindmaps.',
 'Delete copy':'Kopie löschen','Delete this saved copy?':'Diese gespeicherte Kopie löschen?',
 'Copy saved':'Kopie gespeichert',
 Label:'Beschriften','Edit nodes':'Bearbeiten','Select group':'Gruppe auswählen',
 'Group label':'Gruppenbeschriftung','+ Label':'+ Beschriften',
 'Leave blank to remove the label.':'Zum Entfernen der Beschriftung das Feld leer lassen.',
 'Edit title':'Titel ändern','+ Idea':'+ Idee','Move branch':'Zweig bewegen','More actions':'Weitere Aktionen',
 'Change parent':'Neu zuordnen','Tap the new parent':'Neuen Elternknoten antippen',
 'Reset size':'Größe zurücksetzen',Close:'Schließen',
 'Group nodes':'Gruppieren',Ungroup:'Gruppe auflösen',
 'Drag onto a new parent':'Auf den neuen übergeordneten Knoten ziehen',
 'Resize with drag or arrow keys. Double-click to reset.':'Größe durch Ziehen oder mit Pfeiltasten ändern. Doppelklick zum Zurücksetzen.',
 Highlight:'Hervorhebung','Highlight branch':'Zweig hervorheben','Remove highlight':'Hervorhebung entfernen',
 'Highlight this idea and its sub-branches':'Diese Idee und alle Unterzweige hervorheben',
 'Back to tools':'Zurück zu den Tools',Tools:'Tools',Settings:'Einstellungen',
 'Undo (Ctrl+Z)':'Rückgängig (Strg+Z)','Redo (Ctrl+Y)':'Wiederholen (Strg+Y)',
 'File ▾':'Datei ▾','Import mind map':'Mindmap importieren','Export mind map':'Mindmap exportieren',
 'Export PNG':'PNG exportieren','Export SVG':'SVG exportieren','New map':'Neue Mindmap',
 '+ Add idea':'+ Idee','Mind map':'Mindmap','Group styles':'Gruppenstile',
 'Zoom out':'Verkleinern','Zoom in':'Vergrößern','Fit map to screen':'Mindmap einpassen',
 'Saved locally':'Lokal gespeichert','Session only':'Nur für diese Sitzung',
 'Node title':'Knotentitel','Node settings':'Knoteneinstellungen','Add idea':'Idee hinzufügen',
 'Group style':'Gruppenstil','Remove idea?':'Idee entfernen?',Save:'Speichern',
 Apply:'Anwenden','Create map':'Erstellen',Remove:'Entfernen',Cancel:'Abbrechen',
 'This replaces your current map. You can undo this change.':'Die aktuelle Mindmap wird ersetzt. Du kannst dies rückgängig machen.',
 '+ New group':'+ Neue Gruppe',Idea:'Idee','Cross out this idea and its sub-branches':'Diese Idee und alle Unterzweige durchstreichen',
 Group:'Gruppe','Group name':'Gruppenname',Fill:'Füllung',Border:'Rahmen',Style:'Stil',
 Solid:'Durchgezogen',Dashed:'Gestrichelt',Dotted:'Gepunktet',None:'Kein Rahmen',
 'Style changes apply to the whole group.':'Stiländerungen gelten für die gesamte Gruppe.',
 'Snap to grid':'Am Raster ausrichten','Show grid':'Raster anzeigen','Grid spacing':'Rasterabstand',
 'Turn off for smooth movement. When on, the center of the node you move snaps to the nearest grid point.':'Wenn aktiviert, rastet die Mitte des Knotens beim Verschieben am nächsten Rasterpunkt ein. Deaktiviere diese Option für freie Bewegung.',
 'Fine · 12 px':'Fein · 12 px','Wide · 44 px':'Weit · 44 px',Done:'Fertig',
 Select:'Auswählen','Edit selection':'Auswahl bearbeiten','Clear selection':'Auswahl aufheben',
 'Keep unchanged':'Unverändert lassen','Cross out':'Durchstreichen',Restore:'Wiederherstellen',
 Titles:'Titel',Strikethrough:'Durchstreichen','Remove strikethrough':'Durchstreichen aufheben',
 'Select nodes':'Knoten auswählen','selected':'ausgewählt','Actions for':'Aktionen für',Edit:'Bearbeiten',
 'Settings for':'Einstellungen für','Add to':'Hinzufügen zu',Move:'Verschieben',
 'Drag or use arrow keys. Hold Ctrl to move the whole branch.':'Ziehen oder Pfeiltasten verwenden. Mit Strg den ganzen Zweig verschieben.',
 'Could not export the map. Try saving as SVG.':'Export fehlgeschlagen. Versuche es als SVG.',
 'Could not read this map. Choose a JSON file exported by Mind Mapper.':'Datei konnte nicht gelesen werden. Wähle eine mit Mind Mapper exportierte JSON-Datei.',
 Main:'Hauptgruppe',Purple:'Lila',Mint:'Mint',Peach:'Pfirsich',Blue:'Blau',
 'New project':'Neues Projekt',Goals:'Ziele','Main outcome':'Hauptergebnis','Success criteria':'Erfolgskriterien',
 People:'Personen',Audience:'Zielgruppe',Partners:'Partner',Resources:'Ressourcen',
 Timeline:'Zeitplan','First steps':'Erste Schritte',Launch:'Start'
};
let de=false;
try{de=localStorage.getItem('mindmapper.language')==='de'}catch{}
function t(text){return de&&Object.hasOwn(german,text)?german[text]:text}

// Capture only the static interface, before any user content is rendered.
const translations=[];
const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
while(walker.nextNode()){
 const node=walker.currentNode,source=node.data.trim();
 if(Object.hasOwn(german,source))translations.push(()=>node.data=t(source));
}
for(const element of document.querySelectorAll('[title],[aria-label],[alt]')){
 for(const attr of ['title','aria-label','alt']){
  const source=element.getAttribute(attr);
  if(source&&Object.hasOwn(german,source))translations.push(()=>element.setAttribute(attr,t(source)));
 }
}
function translateUI(){
 document.documentElement.lang=de?'de':'en';
 for(const translate of translations)translate();
 const toggle=document.querySelector('#language');
 toggle.setAttribute('aria-label',de?'Sprache':'Language');
 for(const option of toggle.querySelectorAll('button')){
  option.setAttribute('aria-pressed',String(option.lang===document.documentElement.lang));
 }
}
translateUI();
