// Analyse IA d'un repas (texte et/ou photo) avec Claude.
// Optionnel : nécessite une clé API Anthropic, gardée uniquement sur l'appareil (comme les identifiants Strava).
import Anthropic from '@anthropic-ai/sdk'
import { getAiKey } from './aiKey'

const num = { type: 'number' }
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items', 'note'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g'],
        properties: { name: { type: 'string' }, grams: num, kcal: num, protein_g: num, carbs_g: num, fat_g: num }
      }
    },
    note: { type: 'string' }
  }
}

const PROMPT = `Tu es diététicien du sport. Estime ce que la personne a mangé (un cycliste qui suit ses apports).
Règles :
- Respecte exactement les quantités données dans la description (ex. « 2 steaks de 120 g chacun » = 240 g de steak).
- Sinon, estime les portions d'après la photo (taille de l'assiette, couverts) ou, sans photo, une portion normale d'adulte.
- Un plat composé (lasagnes, burger…) peut être une seule ligne ; sépare les éléments bien distincts (viande, féculent, légumes, sauce, boisson).
- Compte l'huile, le beurre et les sauces visibles ou probables.
- Valeurs pour la quantité mangée (pas pour 100 g), noms courts en français.
- note : une phrase courte sur ce qui est incertain (ou chaîne vide).`

export async function analyzeMeal({ text, imageBase64 }) {
  const apiKey = getAiKey()
  if (!apiKey) throw new Error('Ajoute ta clé API dans ⚙️ Réglages pour utiliser l\'analyse IA.')
  // La clé appartient à l'utilisateur et reste dans son navigateur : appel direct depuis l'app
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true })
  const content = []
  if (imageBase64) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imageBase64 } })
  content.push({ type: 'text', text: `${PROMPT}\n\nDescription : ${text?.trim() || '(aucune, utilise la photo)'}` })
  let res
  try {
    res = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { format: { type: 'json_schema', schema: SCHEMA } },
      messages: [{ role: 'user', content }]
    })
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Clé API refusée : vérifie-la dans ⚙️ Réglages.')
    if (e instanceof Anthropic.RateLimitError) throw new Error('Trop de demandes d\'un coup : réessaie dans une minute.')
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Pas de connexion : l\'analyse IA a besoin d\'internet.')
    if (e instanceof Anthropic.APIError) throw new Error(`Erreur de l'IA (${e.status}) : ${e.message}`)
    throw e
  }
  if (res.stop_reason === 'refusal') throw new Error('L\'IA n\'a pas pu analyser ce repas. Décris-le en texte.')
  const block = res.content.find((b) => b.type === 'text')
  if (!block) throw new Error('Réponse vide de l\'IA, réessaie.')
  const out = JSON.parse(block.text)
  const ok = (v) => Number.isFinite(v) && v >= 0
  return {
    note: out.note || '',
    items: out.items.filter((x) => x.name && ok(x.grams) && ok(x.kcal)).map((x) => ({
      name: x.name, g: Math.round(x.grams), kcal: x.kcal, P: ok(x.protein_g) ? x.protein_g : 0, C: ok(x.carbs_g) ? x.carbs_g : 0, F: ok(x.fat_g) ? x.fat_g : 0
    }))
  }
}
