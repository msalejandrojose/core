import { describe, expect, it } from 'vitest';
import { coupleSteps } from './onboarding';

describe('primeros pasos de los novios', () => {
  it('invita por su nombre a quien falta, y ese paso se hace en la tarjeta', () => {
    const s = coupleSteps({
      welcome: false,
      partnerName: 'Hugo',
      partnerEmail: null,
      partnerEntered: false,
    });
    expect(s.pareja.cta).toBe('Invitar a Hugo');
    expect(s.pareja.to).toBeUndefined();
    expect(Object.keys(s)).toEqual(['pareja', 'invitados', 'web', 'tareas']);
  });
});
