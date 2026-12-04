import { belgilanganlar } from '../ilova/belgilanganlar';

/**
 * O'qilgan darslar (Darslik ro'yxatidagi ✓ va "N/M dars o'qildi") — shu telefonda, har foydalanuvchiga alohida
 * (kalit yhq_darslik_oqildi_<userId>). Dars oxirigacha o'qilganda (sahifa oxiri ko'ringanda) belgilanadi.
 */
const oqilgan = belgilanganlar('darslik_oqildi');

export const oqilganlar = oqilgan.oqi;
export const oqildiDeb = oqilgan.belgila;
export const useOqilgan = oqilgan.useBelgilar;
