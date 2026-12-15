// Clé API Anthropic pour l'analyse IA des repas : uniquement dans ce navigateur
import { load, save, remove } from './storage'

export const getAiKey = () => load('ai.key', '')
export const setAiKey = (k) => (k ? save('ai.key', k.trim()) : remove('ai.key'))
