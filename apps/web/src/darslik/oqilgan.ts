import { belgilanganlar } from '../ilova/belgilanganlar';

/**
 * O'qilgan darslar (Darslik ro'yxatidagi ✓ va "N/M dars o'qildi") — shu telefonda, har foydalanuvchiga alohida
 * (kalit yhq_darslik_oqildi_<userId>). Dars oxirigacha o'qilganda (sahifa oxiri ko'ringanda) belgilanadi.
 */
const oqilgan = belgilanganlar('darslik_oqildi');

export const oqilganlar = oqilgan.oqi;
export const oqildiDeb = oqilgan.belgila;
export const useOqilgan = oqilgan.useBelgilar;

/**
 * Saralangan darslar (2026-12-10, @Hisobchi: "O'ziga qiziq joyni foydalanuvchi belgilab qo'yishi, o'sha sahifani shu
 * bo'limda «saralangan» degan papkaga olish") — dars sahifasidagi ☆ tugmasi; Darslik ro'yxatida "Saralangan" bo'limi.
 * O'qilganlar kabi shu telefonda, har foydalanuvchiga alohida.
 */
const saralangan = belgilanganlar('darslik_saralangan');
export const saralashniAlmashtir = saralangan.almashtir;
export const useSaralangan = saralangan.useBelgilar;
