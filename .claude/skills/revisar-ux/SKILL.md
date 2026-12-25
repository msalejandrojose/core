---
name: revisar-ux
description: Revisa la experiencia de uso de Unaly con un equipo de agentes (usuarios de prueba, experto en UX, guardián del diseño, quien arregla y verificador). Úsala al terminar una función o al cambiar una pantalla de bodas, y siempre que se pida "revisa la UX", "pásale el equipo de UX", "¿se entiende esta pantalla?" o "/revisar-ux".
---

# Revisar la UX de Unaly

Uso: `/revisar-ux [corta|completa] [recorrido]`. Sin nada, **corta** y sobre lo que cambia la rama.

| | Corta (cada función) | Completa (cada cierto tiempo) |
|---|---|---|
| Usuarios de prueba | 1, en el tamaño más usado | 1 por cada fila del recorrido |
| Experto y guardián | solo las pantallas tocadas | el recorrido entero |
| Verificador | sí | sí |

La completa gasta bastante: lánzala solo si la piden, y recorrido a recorrido.

## Pasos

1. **Prepara.** `scripts/arrancar.sh` levanta la app en local y crea datos nuevos; imprime las direcciones y
   usuarios. Elige el recorrido en `referencia/recorridos.md`. Crea una carpeta fuera del repo para
   informes y capturas.
2. **Mira.** Lanza a la vez `ux-usuario` (uno por personaje), `ux-experto` y `ux-disenador`. Dale a
   cada uno su sesión de navegador, su carpeta y sus datos. A los usuarios, **solo** personaje, tarea
   y dirección de entrada: si les cuentas lo que ya sabes, dejan de ser usuarios.
3. **Decide.** Junta los informes, quita repetidos y **comprueba tú** cada hallazgo grave antes de darlo por
   bueno. Lo que ha tropezado a un usuario pesa más que lo que opina un experto. Separa los pequeños de los que cambian el flujo.
4. **Enseña antes** los que cambian el flujo: di el problema, tu propuesta y la captura, y espera respuesta. Sigue con el resto.
5. **Arregla.** `ux-arreglador` con la lista cerrada de los pequeños, en una rama `bodas-dev--ux-<recorrido>`.
6. **Verifica.** `ux-verificador`, sin contarle cómo se arregló. Lo que no pase, vuelve al paso 5. A la segunda vuelta sin resolver, para y dilo.
7. **PR a `bodas-dev`** con el antes y el después. **No se fusiona sin el OK del usuario.**

## Resumen final

Qué tarea se probó y si sale a la primera, los fallos arreglados, los que esperan decisión y lo que quedó
sin probar. En lenguaje llano y corto.

## Los agentes

`.claude/agents/`: `ux-usuario`, `ux-experto`, `ux-disenador`, `ux-arreglador`, `ux-verificador`.
Si uno deja pasar algo que luego ve el usuario, añade la regla que faltaba en `referencia/criterios.md`.
