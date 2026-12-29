# Parcours auf den Platz

Agility-Parcoursplan hochladen, prüfen, an den eigenen Platz anpassen und mit dem Handy in AR aufbauen.
Reine Webseite ohne Server und ohne Konto. Pläne bleiben auf dem Gerät.

**Veröffentlichen:** Alle Dateien unverändert auf einen Webspace mit https legen, zum Beispiel GitHub Pages
(Settings → Pages → Branch `main`, Ordner `/root`). Ohne https gibt der Browser die Kamera nicht frei.

**Geräte:** iPhone mit Safari (XR Engine), Android mit Chrome (WebXR, Google Play-Dienste für AR).

**Genauigkeit:** Vor dem ersten Einsatz „Genauigkeit testen“ auf dem Platz laufen lassen und nachmessen.
Gerätemaße nach den FCI-Geräterichtlinien vom 1. Juli 2023 (bei Spannen ein Wert innerhalb der Spanne, Höhen für Large).

`js/kern.js` ist ein kleiner, selbst geschriebener Rechenkern für das Lesen von Fotos. Er wird mit `sh werkzeug/kern.sh` aus `werkzeug/kern.c` gebaut.

**Fremde Bestandteile** (jeweils mit Lizenz im Ordner `vendor`): XR Engine © 2026 Niantic Spatial, Inc.
(XR Engine License Agreement, https://github.com/8thwall/engine/blob/main/LICENSE, nur unverändert und nicht
gegen Bezahlung nutzbar), three.js (MIT), PDF.js (Apache 2.0),
Schrift Barlow (SIL Open Font License). Die Vergleichsschriften `ziffern-*` und `tabelle` sind Auszüge aus Liberation Sans und Carlito (SIL Open Font License).
