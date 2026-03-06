# 🎨 ZomieksPOD — ChatGPT Image & Asset Generation Prompts

This document contains ready-to-use prompts for ChatGPT (with DALL-E) or
Midjourney to generate the design assets needed by the ZomieksPOD design tool.

All dimensions match the tool's rendering pipeline. Files should be saved in
the exact formats and sizes listed below.

---

## Table of Contents

1. [T-Shirt Mockup Templates](#1-t-shirt-mockup-templates)
2. [Fabric Displacement Maps](#2-fabric-displacement-maps)
3. [Fabric Texture Overlays](#3-fabric-texture-overlays)
4. [Background / Studio Scenes](#4-background--studio-scenes)
5. [Print Area Guides](#5-print-area-guides)
6. [Product Photography Mockups](#6-product-photography-mockups)
7. [Colour Swatch References](#7-colour-swatch-references)

---

## 1. T-Shirt Mockup Templates

These are flat-lay or ghost-mannequin t-shirt images used as the base layer
in the design tool canvas.

### Specifications

| Property        | Value                                     |
|-----------------|-------------------------------------------|
| **Dimensions**  | 2000 × 2400 px (matches 500×600 at 4×)   |
| **Format**      | PNG with transparent background           |
| **Colour**      | Pure white (#FFFFFF) or neutral grey      |
| **Style**       | Flat-lay, front view, perfectly centred   |
| **DPI**         | 300 DPI for print quality                 |

### ChatGPT / DALL-E Prompt

```
Create a flat-lay photograph of a plain white crew-neck t-shirt on a
transparent background. The t-shirt should be perfectly symmetrical,
front-facing, with short sleeves spread to the sides. No wrinkles, no
shadows, no background. Studio lighting, product photography style.
Dimensions: 2000×2400 pixels, PNG format with transparency.
```

### Midjourney Prompt

```
flat lay white crew neck t-shirt, transparent background, perfectly
symmetrical, front view, short sleeves spread, no wrinkles, clean
studio product photography --ar 5:6 --s 250 --v 6
```

### Variations Needed

| File Name                       | Colour   | Notes               |
|---------------------------------|----------|----------------------|
| `tshirt-white-front.png`        | #FFFFFF  | Default front view   |
| `tshirt-white-back.png`         | #FFFFFF  | Back view            |
| `tshirt-black-front.png`        | #1A1A1A  | Black front view     |
| `tshirt-black-back.png`         | #1A1A1A  | Black back view      |
| `tshirt-navy-front.png`         | #1B2A4A  | Navy front view      |
| `tshirt-grey-front.png`         | #7F8C8D  | Grey front view      |

---

## 2. Fabric Displacement Maps

Grayscale images that create the illusion of fabric wrinkles and folds
when composited with the design. Mid-gray (128,128,128) = neutral,
lighter = raised, darker = recessed.

### Specifications

| Property        | Value                                     |
|-----------------|-------------------------------------------|
| **Dimensions**  | 2000 × 2400 px (4× engine canvas)        |
| **Format**      | PNG, grayscale, 8-bit                     |
| **Base colour** | #808080 (50% grey = no displacement)      |
| **Value range** | 60–200 (subtle, not extreme)              |

### ChatGPT / DALL-E Prompt

```
Create a grayscale fabric displacement map for a t-shirt mockup.
The image should be 2000×2400 pixels showing subtle fabric wrinkles
and folds typical of a cotton crew-neck t-shirt laid flat. Use
mid-gray (#808080) as the base. Lighter areas represent raised
fabric, darker areas represent creases and folds. Include:
- Subtle vertical centre seam (slightly lighter line)
- Natural draping folds radiating from the collar area
- Soft horizontal wrinkles across the chest area
- Slightly more wrinkles near the armpit areas
The effect should be subtle and realistic, not dramatic.
```

### Midjourney Prompt

```
grayscale displacement map, cotton t-shirt fabric wrinkles and folds,
mid-gray base #808080, subtle creases, flat lay perspective, seamless
texture, technical rendering for 3D compositing --ar 5:6 --s 100 --v 6
```

### Files Needed

| File Name                         | Usage                           |
|-----------------------------------|---------------------------------|
| `displacement-subtle.png`         | Default — light wrinkles        |
| `displacement-medium.png`         | Medium wrinkles for realism     |
| `displacement-heavy.png`          | Heavy wrinkles (worn look)      |
| `displacement-smooth.png`         | Almost flat (new shirt look)    |

---

## 3. Fabric Texture Overlays

Tileable fabric weave patterns applied as overlay to give designs a
"printed on fabric" feel.

### Specifications

| Property        | Value                                     |
|-----------------|-------------------------------------------|
| **Dimensions**  | 512 × 512 px (tileable)                   |
| **Format**      | PNG, RGBA                                 |
| **Opacity**     | Pre-set at ~15% white/black variations    |

### ChatGPT / DALL-E Prompt

```
Create a seamless tileable cotton jersey fabric texture at 512×512
pixels. Show the characteristic knit pattern of a standard t-shirt
material with interlocking loops visible at close range. The texture
should be very subtle — almost invisible at normal viewing distance
but providing a realistic fabric feel when applied as an overlay.
Use very subtle gray tones on a transparent background.
```

### Files Needed

| File Name                       | Type                            |
|---------------------------------|---------------------------------|
| `fabric-cotton-jersey.png`      | Standard cotton knit            |
| `fabric-cotton-smooth.png`      | Smooth premium cotton           |
| `fabric-polyester-blend.png`    | Poly-cotton blend texture       |

---

## 4. Background / Studio Scenes

Clean studio backgrounds for the mockup export. These go behind the
t-shirt in the final rendered mockup.

### Specifications

| Property        | Value                                     |
|-----------------|-------------------------------------------|
| **Dimensions**  | 2000 × 2400 px                            |
| **Format**      | JPEG, quality 90+                         |
| **Style**       | Clean, minimal, professional              |

### ChatGPT / DALL-E Prompt — Clean White Studio

```
Create a clean white photography studio background, 2000×2400 pixels.
Subtle gradient from pure white at top to very light gray (#f0f0f0)
at bottom. Smooth, seamless, no visible floor line. Soft ambient
lighting with a very gentle shadow zone at the bottom third.
Professional product photography backdrop.
```

### ChatGPT / DALL-E Prompt — Lifestyle Scene

```
Create a flat lay background scene for t-shirt product photography.
2000×2400 pixels. Light wooden table surface with subtle grain
texture. Minimal styling — perhaps a small plant and pair of
sunglasses in the top-left corner. Clean, bright, Instagram-style
product photo aesthetic. Leave the centre clear for the t-shirt.
```

### Files Needed

| File Name                       | Style                           |
|---------------------------------|---------------------------------|
| `bg-studio-white.jpg`           | Clean white gradient            |
| `bg-studio-gray.jpg`            | Light gray gradient             |
| `bg-lifestyle-wood.jpg`         | Wooden table flat lay           |
| `bg-lifestyle-marble.jpg`       | Marble surface flat lay         |

---

## 5. Print Area Guides

Visual guides showing the safe printing area on different garment types.

### Specifications

| Property        | Value                                     |
|-----------------|-------------------------------------------|
| **Dimensions**  | 2000 × 2400 px                            |
| **Format**      | PNG with transparency                     |
| **Print area**  | 680 × 962 px (centred on chest)           |

> The print area is 160×226 in the 500×600 canvas, scaled to 4×.
> Positioned at (680, 440) from top-left at 4× scale.

### ChatGPT / DALL-E Prompt

```
Create a visual guide overlay showing the safe print area on a
t-shirt. 2000×2400 pixels, transparent background. Draw a dashed
purple rectangle (680×962 pixels) centred horizontally at vertical
position 440px from top. Add corner brackets and a label "PRINT AREA"
above the rectangle. Use purple (#4f46e5) at 60% opacity for all
guide elements. This is a technical overlay, not a photograph.
```

---

## 6. Product Photography Mockups

High-quality realistic mockups for the storefront product listings.
These should look like real product photos.

### Specifications

| Property        | Value                                     |
|-----------------|-------------------------------------------|
| **Dimensions**  | 1200 × 1200 px (square for social/PDP)    |
| **Format**      | PNG or JPEG                               |
| **Style**       | Model or ghost mannequin                  |

### ChatGPT / DALL-E Prompt — Ghost Mannequin

```
Create a ghost mannequin product photograph of a plain white
crew-neck t-shirt. 1200×1200 pixels. The t-shirt should appear
to be worn by an invisible mannequin, showing natural 3D shape
and fabric draping. Studio lighting with soft shadows. Clean
white background. Professional e-commerce product photography
style. High detail on fabric texture and stitching.
```

### ChatGPT / DALL-E Prompt — Model Wearing

```
Create a product photograph of a young person wearing a plain
white crew-neck t-shirt. 1200×1200 pixels. Model facing camera,
casual pose, hands at sides. Clean, bright studio background.
The chest area of the t-shirt should be clearly visible and
relatively flat (good surface for design overlay). Professional
e-commerce lifestyle photography style.
```

### Files Needed

| File Name                        | Style                          |
|----------------------------------|--------------------------------|
| `mockup-ghost-white.png`         | Ghost mannequin, white tee     |
| `mockup-ghost-black.png`         | Ghost mannequin, black tee     |
| `mockup-model-male-white.png`    | Male model, white tee          |
| `mockup-model-female-white.png`  | Female model, white tee        |

---

## 7. Colour Swatch References

Accurate colour reference swatches for the t-shirt colour picker.

### Exact Colours (from design tool palette)

| Name     | Hex Code  | RGB               |
|----------|-----------|-------------------|
| Black    | `#1A1A1A` | (26, 26, 26)      |
| White    | `#FFFFFF` | (255, 255, 255)   |
| Navy     | `#1B2A4A` | (27, 42, 74)      |
| Red      | `#C0392B` | (192, 57, 43)     |
| Grey     | `#7F8C8D` | (127, 140, 141)   |
| Charcoal | `#2C3E50` | (44, 62, 80)      |
| Olive    | `#556B2F` | (85, 107, 47)     |
| Maroon   | `#6B1C23` | (107, 28, 35)     |
| Royal    | `#2E5DB3` | (46, 93, 179)     |
| Sand     | `#D4C5A9` | (212, 197, 169)   |
| Sage     | `#9CAF88` | (156, 175, 136)   |
| Pink     | `#E8A0BF` | (232, 160, 191)   |

---

## File Organisation

Place generated assets in the following structure:

```
packages/design-tool/
  public/
    assets/
      mockups/
        tshirt-white-front.png
        tshirt-white-back.png
        tshirt-black-front.png
        ...
      displacement/
        displacement-subtle.png
        displacement-medium.png
        ...
      textures/
        fabric-cotton-jersey.png
        ...
      backgrounds/
        bg-studio-white.jpg
        ...
```

---

## Technical Integration Notes

### Canvas Engine Export Pipeline

The design tool uses these render scales:

| Export Type       | Scale | Output Size     | Usage              |
|-------------------|-------|-----------------|--------------------|
| Live preview      | 1×    | 500 × 600 px   | Editor canvas      |
| Standard mockup   | 4×    | 2000 × 2400 px | Product listings   |
| HD realistic      | 4×    | 2000 × 2400 px | With displacement  |
| Print-ready       | ~15×  | 2480 × 3508 px | A4 at 300 DPI      |

### Displacement Map Integration

To use a custom displacement map image instead of the procedural one:

```typescript
// In CanvasEngine.exportRealisticMockup()
const blob = await engine.exportRealisticMockup("/assets/displacement/displacement-medium.png");
```

### Colour Matching

When generating t-shirt images in specific colours, ensure the exact hex
values from the palette above are used. AI image generators often shift
colours — use Photoshop or GIMP to colour-correct after generation.

---

## Batch Generation Script

For generating all assets at once, use this sequence of prompts in a
ChatGPT session:

1. Start with the white front t-shirt template
2. Generate the displacement maps (all 4 variants)
3. Generate fabric textures (all 3 variants)
4. Generate backgrounds (all 4 variants)
5. Colour-shift the white t-shirt to create other colour variants

> **Tip:** Ask ChatGPT to "keep the exact same camera angle, lighting,
> and composition" when generating colour variants to ensure consistency.
