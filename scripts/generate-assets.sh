#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ASSETS="$ROOT/assets"
TMP="$ROOT/.asset-tmp"

mkdir -p "$ASSETS"/{board,components,combos,projectiles,load,icons,fx,audio,animations} "$TMP"

quality_name() {
  case "$1" in
    1) echo scrap ;;
    2) echo tuned ;;
    3) echo charged ;;
    4) echo primed ;;
    5) echo tesla ;;
  esac
}

quality_color() {
  case "$1" in
    1) echo "#7a8794" ;;
    2) echo "#8fd0a0" ;;
    3) echo "#6cb6ff" ;;
    4) echo "#c78cff" ;;
    5) echo "#ffe45a" ;;
  esac
}

type_color() {
  case "$1" in
    capacitor) echo "#8fc4ff" ;;
    coil) echo "#b98cff" ;;
    emitter) echo "#7fe0c0" ;;
    arcnode) echo "#ff9a46" ;;
    discharge) echo "#ff5470" ;;
    choke) echo "#66d9e8" ;;
    rectifier) echo "#ff6b3d" ;;
    regulator) echo "#b6e05a" ;;
    *) echo "#eaf6ff" ;;
  esac
}

unit_color() {
  case "$1" in
    mote) echo "#c4cbd6" ;;
    spark) echo "#e6f0ff" ;;
    slug) echo "#9aa2ad" ;;
    cluster) echo "#d4dde8" ;;
    filament) echo "#7ad3ff" ;;
    dynamo|overload) echo "#a45cff" ;;
    *) echo "#ffffff" ;;
  esac
}

draw_sprite() {
  local out="$1" w="$2" h="$3"
  shift 3
  local base="$TMP/$(echo "$out" | tr '/' '_')"
  local config="$base.config.json"
  local actions="$base.actions.json"
  cat > "$config" <<EOF
{"width":$w,"height":$h,"background":"transparent","actions":"$actions","preview":"$base.preview.png","layers":"$base.layers.json"}
EOF
  draw init --config "$config" >/dev/null
  "$@"
  draw render --config "$config" --actions "$actions" --out "$out" --width "$w" --height "$h" >/dev/null
}

sheet_sprite() {
  local dir="$1" w="$2" h="$3" frames="$4"
  shift 4
  mkdir -p "$dir"
  local base="$TMP/$(echo "$dir" | tr '/' '_')"
  local config="$base.sheet.json"
  local actions="$base.actions.json"
  local frame_list="["
  local i
  for ((i=0;i<frames;i++)); do
    if [ "$i" -gt 0 ]; then
      frame_list+=","
    fi
    frame_list+="$i"
  done
  frame_list+="]"
  cat > "$config" <<EOF
{"width":$w,"height":$h,"background":"transparent","frames":$frame_list,"actions":"$actions","preview":"$base.preview.gif","layers":"$base.layers.json"}
EOF
  draw-sheet init --config "$config" >/dev/null
  SHEET_CONFIG="$config" "$@"
  for ((i=0;i<frames;i++)); do
    draw-sheet render --config "$config" --actions "$actions" --out "$dir/frame-$i.png" --width "$w" --height "$h" --frame "$i" >/dev/null
  done
}

particle_system() {
  local name="$1" duration="$2" width="$3" height="$4"
  shift 4
  local dir="$ASSETS/fx/$name"
  mkdir -p "$dir"
  local config="$TMP/$name.particle.json"
  cat > "$config" <<EOF
{"width":$width,"height":$height,"duration_ms":$duration,"fps":30,"log":"$TMP/$name.particle.log.json","preview":"$dir/preview.gif","system":"$dir/system.json"}
EOF
  particle-2d init --config "$config" >/dev/null
  "$@"
  particle-2d render --config "$config" >/dev/null
}

synth_sound() {
  local name="$1" dur="$2"
  shift 2
  local dir="$ASSETS/audio"
  mkdir -p "$dir"
  local config="$TMP/$name.sfx.json"
  cat > "$config" <<EOF
{"sample_rate":44100,"channels":"stereo","max_duration_ms":$dur,"seed":12345,"actions":"$TMP/$name.sfx.log.json","preview":"$dir/$name.png","wav":"$dir/$name.wav"}
EOF
  sfx-synth init --config "$config" >/dev/null
  "$@"
  sfx-synth render --config "$config" >/dev/null
}

music_track() {
  local name="$1" dur="$2"
  shift 2
  local dir="$ASSETS/audio"
  local config="$TMP/$name.music.json"
  cat > "$config" <<EOF
{"sample_rate":44100,"channels":"stereo","max_duration_ms":$dur,"seed":4242,"actions":"$TMP/$name.music.log.json","preview":"$dir/$name.png","wav":"$dir/$name.wav","mid":"$dir/$name.mid"}
EOF
  music init --config "$config" >/dev/null
  "$@"
  music render --config "$config" >/dev/null
}

draw_component() {
  local out="$1" accent="$2" quality="$3" kind="$4" combo="${5:-0}"
  local tier_ring
  tier_ring="$(quality_color "$quality")"
  draw_sprite "$out" 40 40 bash -lc "
    draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 17 --color '#1f252c' >/dev/null
    draw stroke-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 17 --color '$tier_ring' >/dev/null
    draw fill-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 10 --y 10 --width 20 --height 20 --color '#2b333c' >/dev/null
    draw fill-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 18 --y 5 --width 8 --height 9 --color '$accent' >/dev/null
    draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 26 --cy 14 --r 5 --color '$accent' >/dev/null
    draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 20 --y0 20 --x1 33 --y1 9 --color '$accent' >/dev/null
    draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 8 --y0 30 --x1 31 --y1 30 --color '$tier_ring' >/dev/null
    if [ '$quality' -ge 4 ]; then draw stroke-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 12 --color '#eaf6ff' >/dev/null; fi
    if [ '$quality' -eq 5 ]; then draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 5 --y0 20 --x1 12 --y1 8 --color '#ffe45a' >/dev/null; draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 28 --y0 31 --x1 35 --y1 15 --color '#ffe45a' >/dev/null; fi
    case '$kind' in
      capacitor) draw fill-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 8 --y 16 --width 10 --height 8 --color '$accent' >/dev/null ;;
      coil) draw stroke-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 18 --cy 20 --r 6 --color '$accent' >/dev/null ;;
      emitter) draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 9 --y0 13 --x1 30 --y1 26 --color '$accent' >/dev/null ;;
      arcnode) draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 8 --color '$accent' >/dev/null ;;
      discharge) draw fill-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 7 --y 12 --width 18 --height 14 --color '$accent' >/dev/null ;;
      choke) draw stroke-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 9 --y 11 --width 12 --height 16 --color '$accent' >/dev/null ;;
      rectifier) draw fill-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 8 --y 13 --width 14 --height 12 --color '$accent' >/dev/null ;;
      regulator) draw stroke-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 10 --color '$accent' >/dev/null; draw stroke-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 6 --color '$accent' >/dev/null ;;
    esac
    if [ '$combo' -eq 1 ]; then draw stroke-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 5 --y 5 --width 30 --height 30 --color '#ffe9a8' >/dev/null; fi
  "
}

draw_unit() {
  local out="$1" accent="$2" kind="$3"
  draw_sprite "$out" 28 28 bash -lc "
    draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 14 --cy 14 --r 10 --color '#1f252c' >/dev/null
    draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 14 --cy 14 --r 8 --color '$accent' >/dev/null
    draw stroke-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 14 --cy 14 --r 11 --color '#dfe7f0' >/dev/null
    case '$kind' in
      spark) draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 14 --y0 2 --x1 24 --y1 14 --color '#eaf6ff' >/dev/null ;;
      slug) draw fill-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 5 --y 9 --width 18 --height 10 --color '#7a8794' >/dev/null ;;
      cluster) draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 8 --cy 11 --r 3 --color '#f3f7ff' >/dev/null; draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 19 --cy 16 --r 3 --color '#f3f7ff' >/dev/null ;;
      filament) draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 2 --y0 18 --x1 26 --y1 10 --color '#7ad3ff' >/dev/null; draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 7 --y0 6 --x1 21 --y1 22 --color '#bdf3ff' >/dev/null ;;
      dynamo|overload) draw stroke-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 14 --cy 14 --r 6 --color '#ffffff' >/dev/null; draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 6 --y0 4 --x1 20 --y1 24 --color '#f5d0ff' >/dev/null ;;
    esac
  "
}

draw_icon() {
  local out="$1" accent="$2" shape="$3"
  draw_sprite "$out" 20 20 bash -lc "
    case '$shape' in
      coin) draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 10 --cy 10 --r 7 --color '$accent' >/dev/null ;;
      shield) draw fill-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 4 --y 4 --width 12 --height 12 --color '$accent' >/dev/null ;;
      bolt) draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 7 --y0 2 --x1 12 --y1 10 --color '$accent' >/dev/null; draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 12 --y0 10 --x1 8 --y1 18 --color '$accent' >/dev/null ;;
      tower) draw fill-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 5 --y 5 --width 10 --height 10 --color '$accent' >/dev/null ;;
    esac
  "
}

draw_board_sprite() {
  local out="$1" kind="$2"
  draw_sprite "$out" 40 40 bash -lc "
    case '$kind' in
      substrate)
        draw fill-background --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --color '#12161b' >/dev/null
        draw fill-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 0 --y 0 --width 40 --height 40 --color '#12161b' >/dev/null
        draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 0 --y0 9 --x1 39 --y1 14 --color '#151b22' >/dev/null
        draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 4 --y0 33 --x1 28 --y1 26 --color '#0e1216' >/dev/null
      ;;
      entry)
        draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 15 --color '#123245' >/dev/null
        draw stroke-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 12 --color '#4ac6ff' >/dev/null
        draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 9 --y0 20 --x1 31 --y1 20 --color '#eaf6ff' >/dev/null
      ;;
      collector)
        draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 15 --color '#4a1f1f' >/dev/null
        draw stroke-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 12 --color '#ff5a52' >/dev/null
        draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 10 --y0 11 --x1 30 --y1 29 --color '#ffb0aa' >/dev/null
        draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 30 --y0 11 --x1 10 --y1 29 --color '#ffb0aa' >/dev/null
      ;;
      waypoint)
        draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 6 --color '#3d7fa8' >/dev/null
        draw stroke-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 9 --color '#eaf6ff' >/dev/null
      ;;
      housing)
        draw fill-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 3 --y 3 --width 34 --height 34 --color '#2b333c' >/dev/null
        draw stroke-rect --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x 3 --y 3 --width 34 --height 34 --color '#5d6b7a' >/dev/null
      ;;
      blocker)
        draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 20 --cy 20 --r 16 --color '#4a4640' >/dev/null
        draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 13 --cy 15 --r 7 --color '#635b52' >/dev/null
        draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 25 --cy 25 --r 6 --color '#72685d' >/dev/null
      ;;
    esac
  "
}

draw_projectile() {
  local out="$1" accent="$2" heavy="$3"
  local radius=3
  if [ "$heavy" -eq 1 ]; then
    radius=5
  fi
  draw_sprite "$out" 20 20 bash -lc "
    draw fill-circle --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --cx 8 --cy 10 --r $radius --color '$accent' >/dev/null
    draw line --config '$TMP/$(echo "$out" | tr '/' '_').config.json' --x0 4 --y0 10 --x1 16 --y1 10 --color '#eaf6ff' >/dev/null
  "
}

draw_board_sprite "$ASSETS/board/substrate.png" substrate
draw_board_sprite "$ASSETS/board/entry.png" entry
draw_board_sprite "$ASSETS/board/collector.png" collector
draw_board_sprite "$ASSETS/board/waypoint.png" waypoint
draw_board_sprite "$ASSETS/board/housing.png" housing
draw_board_sprite "$ASSETS/board/blocker.png" blocker

for t in capacitor coil emitter arcnode discharge choke rectifier regulator; do
  accent="$(type_color "$t")"
  for q in 1 2 3 4 5; do
    draw_component "$ASSETS/components/${t}-$(quality_name "$q").png" "$accent" "$q" "$t"
  done
done

for combo in fusecluster staticweb slagdriver corroder ionprism forkarray nullcore rupturenode blightcoil reactorpile auroralance singularity; do
  draw_component "$ASSETS/combos/$combo.png" "#ffe9a8" 5 capacitor 1
done

draw_projectile "$ASSETS/projectiles/capacitor.png" "#8fc4ff" 0
draw_projectile "$ASSETS/projectiles/emitter.png" "#7fe0c0" 0
draw_projectile "$ASSETS/projectiles/discharge.png" "#ff5470" 1
draw_projectile "$ASSETS/projectiles/choke.png" "#66d9e8" 0
draw_projectile "$ASSETS/projectiles/rectifier.png" "#ff6b3d" 0

for u in mote spark slug cluster filament dynamo overload; do
  draw_unit "$ASSETS/load/$u.png" "$(unit_color "$u")" "$u"
done

draw_icon "$ASSETS/icons/charge.png" "#ffcf4a" coin
draw_icon "$ASSETS/icons/integrity.png" "#46d6e6" shield
draw_icon "$ASSETS/icons/wave.png" "#eaf6ff" bolt
for t in capacitor coil emitter arcnode discharge choke rectifier regulator; do
  draw_icon "$ASSETS/icons/$t.png" "$(type_color "$t")" tower
done

sheet_sprite "$ASSETS/animations/load/mote" 28 28 4 bash -lc '
  for f in 0 1 2 3; do
    draw-sheet fill-circle --config "$SHEET_CONFIG" --frame $f --cx 14 --cy 14 --r 8 --color "#c4cbd6" >/dev/null
    draw-sheet stroke-circle --config "$SHEET_CONFIG" --frame $f --cx 14 --cy 14 --r $((9 + (f % 2))) --color "#eaf6ff" >/dev/null
  done
'

for t in capacitor coil emitter arcnode discharge choke rectifier; do
  mkdir -p "$ASSETS/animations/components/$t"
  sheet_sprite "$ASSETS/animations/components/$t" 40 40 4 bash -lc "
    for f in 0 1 2 3; do
      draw-sheet fill-circle --config \"\$SHEET_CONFIG\" --frame \$f --cx 20 --cy 20 --r 12 --color '#2b333c' >/dev/null
      draw-sheet stroke-circle --config \"\$SHEET_CONFIG\" --frame \$f --cx 20 --cy 20 --r \$((8 + (\$f % 2) * 2)) --color '$(type_color "$t")' >/dev/null
    done
  "
done

sheet_sprite "$ASSETS/animations/components/regulator" 40 40 4 bash -lc '
  for f in 0 1 2 3; do
    draw-sheet stroke-circle --config "$SHEET_CONFIG" --frame $f --cx 20 --cy 20 --r $((8 + f)) --color "#b6e05a" >/dev/null
  done
'

for combo in fusecluster staticweb slagdriver corroder ionprism forkarray nullcore rupturenode blightcoil reactorpile auroralance singularity; do
  mkdir -p "$ASSETS/animations/combos/$combo"
  sheet_sprite "$ASSETS/animations/combos/$combo" 40 40 4 bash -lc "
    for f in 0 1 2 3; do
      draw-sheet stroke-circle --config \"\$SHEET_CONFIG\" --frame \$f --cx 20 --cy 20 --r \$((8 + \$f)) --color '#ffe9a8' >/dev/null
      draw-sheet fill-circle --config \"\$SHEET_CONFIG\" --frame \$f --cx 20 --cy 20 --r 6 --color '#ffcf75' >/dev/null
    done
  "
done

sheet_sprite "$ASSETS/animations/load/spark" 28 28 4 bash -lc '
  for f in 0 1 2 3; do
    draw-sheet line --config "$SHEET_CONFIG" --frame $f --x0 6 --y0 $((4 + f)) --x1 22 --y1 $((18 - f)) --color "#eaf6ff" >/dev/null
  done
'
sheet_sprite "$ASSETS/animations/load/slug" 28 28 4 bash -lc '
  for f in 0 1 2 3; do
    draw-sheet fill-rect --config "$SHEET_CONFIG" --frame $f --x 5 --y $((8 + (f % 2))) --width 18 --height 10 --color "#9aa2ad" >/dev/null
  done
'
sheet_sprite "$ASSETS/animations/load/cluster" 28 28 4 bash -lc '
  for f in 0 1 2 3; do
    draw-sheet fill-circle --config "$SHEET_CONFIG" --frame $f --cx $((8 + f % 2)) --cy 11 --r 3 --color "#f3f7ff" >/dev/null
    draw-sheet fill-circle --config "$SHEET_CONFIG" --frame $f --cx 19 --cy $((15 + f % 2)) --r 3 --color "#f3f7ff" >/dev/null
  done
'
sheet_sprite "$ASSETS/animations/load/filament" 28 28 4 bash -lc '
  for f in 0 1 2 3; do
    draw-sheet line --config "$SHEET_CONFIG" --frame $f --x0 4 --y0 $((18 - f)) --x1 24 --y1 $((10 + f)) --color "#7ad3ff" >/dev/null
    draw-sheet line --config "$SHEET_CONFIG" --frame $f --x0 8 --y0 6 --x1 20 --y1 22 --color "#bdf3ff" >/dev/null
  done
'
sheet_sprite "$ASSETS/animations/load/dynamo" 28 28 4 bash -lc '
  for f in 0 1 2 3; do
    draw-sheet stroke-circle --config "$SHEET_CONFIG" --frame $f --cx 14 --cy 14 --r $((9 + f % 2)) --color "#a45cff" >/dev/null
    draw-sheet stroke-circle --config "$SHEET_CONFIG" --frame $f --cx 14 --cy 14 --r $((5 + (f + 1) % 2)) --color "#f0ddff" >/dev/null
  done
'
cp -r "$ASSETS/animations/load/dynamo" "$ASSETS/animations/load/overload"

sheet_sprite "$ASSETS/animations/press" 48 48 4 bash -lc '
  for f in 0 1 2 3; do
    draw-sheet fill-rect --config "$SHEET_CONFIG" --frame $f --x 8 --y 8 --width 32 --height 24 --color "#2b333c" >/dev/null
    draw-sheet fill-rect --config "$SHEET_CONFIG" --frame $f --x 20 --y $((4 + f * 4)) --width 8 --height 12 --color "#ffcf4a" >/dev/null
  done
'

particle_system build-spark 700 120 120 bash -lc "
  particle-2d add-emitter --config '$TMP/build-spark.particle.json' --name core --shape point --x 60 --y 60 --burst 25 --lifetime 420 --speed 38 --speed-spread 18 --cone-angle 360 >/dev/null
  particle-2d set-forces --config '$TMP/build-spark.particle.json' --gravity -5 --drag 1.2 --turbulence 12,0.2 >/dev/null
  particle-2d set-particle --config '$TMP/build-spark.particle.json' --emitter core --size-curve ease-out --size-from 1.2 --size-to 0.1 --opacity-curve ease-out --opacity-from 1 --opacity-to 0 --color-gradient '#eaf6ff@0,#4ac6ff@0.5,#ffcf4a@1' --stretch 2 >/dev/null
"
particle_system combine-flash 800 140 140 bash -lc "
  particle-2d add-emitter --config '$TMP/combine-flash.particle.json' --name blast --shape disc --x 70 --y 70 --radius 8 --burst 34 --lifetime 500 --speed 55 --speed-spread 20 --cone-angle 360 >/dev/null
  particle-2d set-forces --config '$TMP/combine-flash.particle.json' --radial 22 --drag 0.8 >/dev/null
  particle-2d set-particle --config '$TMP/combine-flash.particle.json' --emitter blast --size-curve ease-out --size-from 1.4 --size-to 0.1 --opacity-curve ease-out --opacity-from 1 --opacity-to 0 --color-gradient '#ffffff@0,#ffe45a@0.4,#c78cff@1' --stretch 1.6 >/dev/null
"
particle_system arc-bolt 500 220 60 bash -lc "
  particle-2d add-emitter --config '$TMP/arc-bolt.particle.json' --name bolt --shape edge --x 10 --y 30 --size-x 200 --burst 30 --lifetime 220 --speed 0 >/dev/null
  particle-2d set-particle --config '$TMP/arc-bolt.particle.json' --emitter bolt --size-curve linear --size-from 0.7 --size-to 0.1 --opacity-curve ease-out --opacity-from 1 --opacity-to 0 --color-gradient '#eaf6ff@0,#8fc4ff@0.6,#4ac6ff@1' --stretch 4 >/dev/null
"
particle_system chain-lightning 550 240 100 bash -lc "
  particle-2d add-emitter --config '$TMP/chain-lightning.particle.json' --name chain --shape edge --x 20 --y 50 --size-x 200 --burst 42 --lifetime 250 --speed 0 >/dev/null
  particle-2d set-particle --config '$TMP/chain-lightning.particle.json' --emitter chain --size-curve linear --size-from 0.9 --size-to 0.15 --opacity-curve ease-out --opacity-from 1 --opacity-to 0 --color-gradient '#ffffff@0,#b98cff@0.5,#6cb6ff@1' --stretch 5 >/dev/null
"
particle_system spark-spray 450 160 80 bash -lc "
  particle-2d add-emitter --config '$TMP/spark-spray.particle.json' --name sparks --shape cone --x 20 --y 40 --radius 4 --burst 20 --lifetime 240 --speed 70 --speed-spread 24 --dir-x 1 --dir-y 0 --cone-angle 18 >/dev/null
  particle-2d set-forces --config '$TMP/spark-spray.particle.json' --drag 1.4 --wind 10,0 >/dev/null
  particle-2d set-particle --config '$TMP/spark-spray.particle.json' --emitter sparks --size-curve linear --size-from 0.5 --size-to 0.1 --opacity-curve ease-out --opacity-from 1 --opacity-to 0 --color-gradient '#7fe0c0@0,#eaf6ff@0.5,#7fe0c0@1' --stretch 3 >/dev/null
"
particle_system discharge-ring 700 160 160 bash -lc "
  particle-2d add-emitter --config '$TMP/discharge-ring.particle.json' --name ring --shape disc --x 80 --y 80 --radius 4 --burst 50 --lifetime 380 --speed 50 --speed-spread 6 --cone-angle 360 >/dev/null
  particle-2d set-forces --config '$TMP/discharge-ring.particle.json' --radial 20 --drag 1.3 >/dev/null
  particle-2d set-particle --config '$TMP/discharge-ring.particle.json' --emitter ring --size-curve ease-out --size-from 0.8 --size-to 0.15 --opacity-curve ease-out --opacity-from 1 --opacity-to 0 --color-gradient '#ffb36f@0,#ff9a46@0.4,#eaf6ff@1' --stretch 2 >/dev/null
"
particle_system impact-burst 360 100 100 bash -lc "
  particle-2d add-emitter --config '$TMP/impact-burst.particle.json' --name burst --shape point --x 50 --y 50 --burst 14 --lifetime 200 --speed 40 --speed-spread 18 --cone-angle 360 >/dev/null
  particle-2d set-particle --config '$TMP/impact-burst.particle.json' --emitter burst --size-curve linear --size-from 0.8 --size-to 0.1 --opacity-curve ease-out --opacity-from 1 --opacity-to 0 --color-gradient '#ffffff@0,#ffcf4a@0.4,#ff6b3d@1' --stretch 1.8 >/dev/null
"
particle_system death-burst 650 140 140 bash -lc "
  particle-2d add-emitter --config '$TMP/death-burst.particle.json' --name burst --shape disc --x 70 --y 70 --radius 5 --burst 30 --lifetime 340 --speed 48 --speed-spread 20 --cone-angle 360 >/dev/null
  particle-2d set-forces --config '$TMP/death-burst.particle.json' --drag 1.5 --turbulence 8,0.2 >/dev/null
  particle-2d set-particle --config '$TMP/death-burst.particle.json' --emitter burst --size-curve ease-out --size-from 1 --size-to 0.1 --opacity-curve ease-out --opacity-from 1 --opacity-to 0 --color-gradient '#ffffff@0,#8fc4ff@0.5,#c78cff@1' --stretch 2 >/dev/null
"
particle_system leak-alarm 800 160 160 bash -lc "
  particle-2d add-emitter --config '$TMP/leak-alarm.particle.json' --name alarm --shape disc --x 80 --y 80 --radius 8 --burst 40 --lifetime 420 --speed 55 --speed-spread 20 --cone-angle 360 >/dev/null
  particle-2d set-particle --config '$TMP/leak-alarm.particle.json' --emitter alarm --size-curve ease-out --size-from 1.2 --size-to 0.2 --opacity-curve ease-out --opacity-from 1 --opacity-to 0 --color-gradient '#ffffff@0,#ff5a52@0.4,#ffb0aa@1' --stretch 1.5 >/dev/null
"
particle_system slow-snap 500 100 100 bash -lc "
  particle-2d add-emitter --config '$TMP/slow-snap.particle.json' --name slow --shape disc --x 50 --y 50 --radius 4 --burst 20 --lifetime 280 --speed 22 --speed-spread 8 --cone-angle 360 >/dev/null
  particle-2d set-particle --config '$TMP/slow-snap.particle.json' --emitter slow --size-curve linear --size-from 0.9 --size-to 0.1 --opacity-curve ease-out --opacity-from 1 --opacity-to 0 --color-gradient '#eaf6ff@0,#66d9e8@0.6,#66d9e8@1' --stretch 1.4 >/dev/null
"
particle_system burn-dot 700 90 90 bash -lc "
  particle-2d add-emitter --config '$TMP/burn-dot.particle.json' --name burn --shape point --x 45 --y 45 --rate 20 --lifetime 220 --speed 12 --speed-spread 6 --dir-x 0 --dir-y 1 --cone-angle 45 >/dev/null
  particle-2d set-forces --config '$TMP/burn-dot.particle.json' --wind 2,5 --drag 1.2 >/dev/null
  particle-2d set-particle --config '$TMP/burn-dot.particle.json' --emitter burn --size-curve ease-out --size-from 0.5 --size-to 0.1 --opacity-curve ease-out --opacity-from 1 --opacity-to 0 --color-gradient '#ffe0c9@0,#ff6b3d@0.5,#7a200a@1' --stretch 1.2 >/dev/null
"
particle_system aura-pulse 1200 180 180 bash -lc "
  particle-2d add-emitter --config '$TMP/aura-pulse.particle.json' --name aura --shape disc --x 90 --y 90 --radius 5 --burst 30 --at 0 --lifetime 800 --speed 35 --speed-spread 5 --cone-angle 360 >/dev/null
  particle-2d set-particle --config '$TMP/aura-pulse.particle.json' --emitter aura --size-curve linear --size-from 0.9 --size-to 0.2 --opacity-curve ease-out --opacity-from 0.6 --opacity-to 0 --color-gradient '#b6e05a@0,#eaf6ff@0.4,#b6e05a@1' --stretch 1 >/dev/null
"

synth_sound stamp 900 bash -lc "
  sfx-synth add-voice --config '$TMP/stamp.sfx.json' --name hit --wave noise --dur 180 --gain -8 >/dev/null
  sfx-synth set-envelope --config '$TMP/stamp.sfx.json' --voice hit --env punch >/dev/null
  sfx-synth add-voice --config '$TMP/stamp.sfx.json' --name tone --wave square --freq 110 --dur 220 --gain -14 >/dev/null
  sfx-synth set-envelope --config '$TMP/stamp.sfx.json' --voice tone --env pluck >/dev/null
"
synth_sound zap 900 bash -lc "
  sfx-synth add-voice --config '$TMP/zap.sfx.json' --name bolt --wave saw --freq 620 --dur 160 --gain -12 >/dev/null
  sfx-synth set-envelope --config '$TMP/zap.sfx.json' --voice bolt --env punch >/dev/null
  sfx-synth set-pitch --config '$TMP/zap.sfx.json' --voice bolt --slide-to 240 --over 120 >/dev/null
  sfx-synth add-voice --config '$TMP/zap.sfx.json' --name hiss --wave noise --dur 120 --gain -18 >/dev/null
  sfx-synth set-envelope --config '$TMP/zap.sfx.json' --voice hiss --env pluck >/dev/null
"
synth_sound chain 1000 bash -lc "
  sfx-synth add-voice --config '$TMP/chain.sfx.json' --name chain --wave square --freq 480 --dur 260 --gain -14 >/dev/null
  sfx-synth set-envelope --config '$TMP/chain.sfx.json' --voice chain --env gate >/dev/null
  sfx-synth add-arpeggio --config '$TMP/chain.sfx.json' --voice chain --rate 18 --depth 7 >/dev/null
  sfx-synth add-voice --config '$TMP/chain.sfx.json' --name fizz --wave noise --dur 250 --gain -22 >/dev/null
  sfx-synth set-envelope --config '$TMP/chain.sfx.json' --voice fizz --env pluck >/dev/null
"
synth_sound discharge 1200 bash -lc "
  sfx-synth add-voice --config '$TMP/discharge.sfx.json' --name boom --wave saw --freq 180 --dur 320 --gain -10 >/dev/null
  sfx-synth set-envelope --config '$TMP/discharge.sfx.json' --voice boom --env punch >/dev/null
  sfx-synth set-pitch --config '$TMP/discharge.sfx.json' --voice boom --slide-to 70 --over 220 >/dev/null
  sfx-synth add-distortion --config '$TMP/discharge.sfx.json' --voice boom --drive 0.55 >/dev/null
"
synth_sound combine 1200 bash -lc "
  sfx-synth add-voice --config '$TMP/combine.sfx.json' --name rise --wave sine --freq 320 --dur 420 --gain -12 >/dev/null
  sfx-synth set-envelope --config '$TMP/combine.sfx.json' --voice rise --env swell >/dev/null
  sfx-synth set-pitch --config '$TMP/combine.sfx.json' --voice rise --slide-to 820 --over 360 >/dev/null
"
synth_sound kill 800 bash -lc "
  sfx-synth add-voice --config '$TMP/kill.sfx.json' --name pop --wave triangle --freq 320 --dur 120 --gain -10 >/dev/null
  sfx-synth set-envelope --config '$TMP/kill.sfx.json' --voice pop --env punch >/dev/null
  sfx-synth add-voice --config '$TMP/kill.sfx.json' --name crackle --wave noise --dur 100 --gain -18 >/dev/null
  sfx-synth set-envelope --config '$TMP/kill.sfx.json' --voice crackle --env pluck >/dev/null
"
synth_sound leak 1000 bash -lc "
  sfx-synth add-voice --config '$TMP/leak.sfx.json' --name alarm --wave square --freq 260 --dur 360 --gain -12 >/dev/null
  sfx-synth set-envelope --config '$TMP/leak.sfx.json' --voice alarm --env gate >/dev/null
  sfx-synth add-vibrato --config '$TMP/leak.sfx.json' --voice alarm --depth 20 --rate 12 >/dev/null
"
synth_sound slow 900 bash -lc "
  sfx-synth add-voice --config '$TMP/slow.sfx.json' --name hum --wave sine --freq 240 --dur 240 --gain -18 >/dev/null
  sfx-synth set-envelope --config '$TMP/slow.sfx.json' --voice hum --env swell >/dev/null
"
synth_sound burn 900 bash -lc "
  sfx-synth add-voice --config '$TMP/burn.sfx.json' --name sizzle --wave noise --dur 260 --gain -22 >/dev/null
  sfx-synth set-envelope --config '$TMP/burn.sfx.json' --voice sizzle --env gate >/dev/null
"
synth_sound settle 900 bash -lc "
  sfx-synth add-voice --config '$TMP/settle.sfx.json' --name thunk --wave triangle --freq 90 --dur 200 --gain -10 >/dev/null
  sfx-synth set-envelope --config '$TMP/settle.sfx.json' --voice thunk --env punch >/dev/null
"

music_track reactor-bed 12000 bash -lc "
  music set-tempo --config '$TMP/reactor-bed.music.json' --bpm 110 >/dev/null
  music set-time-signature --config '$TMP/reactor-bed.music.json' --num 4 --den 4 >/dev/null
  music define-track --config '$TMP/reactor-bed.music.json' --name bass --instrument saw >/dev/null
  music define-track --config '$TMP/reactor-bed.music.json' --name pulse --instrument square >/dev/null
  music define-track --config '$TMP/reactor-bed.music.json' --name air --instrument sine >/dev/null
  music set-track-fx --config '$TMP/reactor-bed.music.json' --track bass --gain -8 --pan -0.1 --env gate >/dev/null
  music set-track-fx --config '$TMP/reactor-bed.music.json' --track pulse --gain -18 --pan 0.1 --env pluck >/dev/null
  music set-track-fx --config '$TMP/reactor-bed.music.json' --track air --gain -20 --pan 0 --env swell >/dev/null
  for bar in 0 4 8 12; do
    music add-note --config '$TMP/reactor-bed.music.json' --track bass --pitch C2 --t \$bar --dur 1.5 --velocity 110 >/dev/null
    music add-note --config '$TMP/reactor-bed.music.json' --track bass --pitch G1 --t \$((bar+2)) --dur 1.5 --velocity 110 >/dev/null
  done
  for beat in 0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    music add-note --config '$TMP/reactor-bed.music.json' --track pulse --pitch C4 --t \$beat --dur 0.45 --velocity 70 >/dev/null
  done
  music add-note --config '$TMP/reactor-bed.music.json' --track air --pitch G4 --t 0 --dur 4 --velocity 55 >/dev/null
  music add-note --config '$TMP/reactor-bed.music.json' --track air --pitch Bb4 --t 4 --dur 4 --velocity 55 >/dev/null
  music add-note --config '$TMP/reactor-bed.music.json' --track air --pitch G4 --t 8 --dur 4 --velocity 55 >/dev/null
  music add-note --config '$TMP/reactor-bed.music.json' --track air --pitch D5 --t 12 --dur 4 --velocity 55 >/dev/null
"

echo "Assets generated under $ASSETS"
