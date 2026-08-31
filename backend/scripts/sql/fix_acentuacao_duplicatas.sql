-- ============================================================================
-- Normaliza grafias divergentes por acentuação em tipos de custo de manutenção.
--
-- Motivo: o mesmo tipo foi cadastrado com e sem acento ("SIST. PNEUMÁTICO" vs
-- "SIST. PNEUMATICO"), o que duplica linhas nos relatórios e nos filtros.
--
-- Alvo: a grafia ACENTUADA, que já é a canônica do catálogo em 4 dos 5 termos.
-- Idempotente: rodar novamente não altera nada (0 linhas afetadas).
--
-- IMPORTANTE: não remove nenhuma linha nem mexe em FK. Só corrige texto.
-- Linhas do catálogo com mesmo cost_type em grupos diferentes (PEÇAS x SERVIÇOS)
-- são legítimas e permanecem intactas.
-- ============================================================================

BEGIN;

-- 1) Catálogo: única divergência real é SIST. PNEUMATICO (grupo SERVIÇOS).
UPDATE maintenance_cost_type
SET cost_type = 'SIST. PNEUMÁTICO', updated_at = now()
WHERE cost_type = 'SIST. PNEUMATICO';

-- 2) Lançamentos: alinha o texto livre à grafia do catálogo.
UPDATE maintenance_record SET cost_type = 'HIDRÁULICO',       updated_at = now() WHERE cost_type = 'HIDRAULICO';
UPDATE maintenance_record SET cost_type = 'LÂMPADAS',         updated_at = now() WHERE cost_type = 'LAMPADAS';
UPDATE maintenance_record SET cost_type = 'RODÍZIO',          updated_at = now() WHERE cost_type = 'RODIZIO';
UPDATE maintenance_record SET cost_type = 'SIST. PNEUMÁTICO', updated_at = now() WHERE cost_type = 'SIST. PNEUMATICO';
UPDATE maintenance_record SET cost_type = 'TROCA DE ÓLEO',    updated_at = now() WHERE cost_type = 'TROCA DE OLEO';

-- 3) Conferência: deve retornar ZERO linhas após a correção.
SELECT 'RESTOU DUPLICATA -> ' || key AS alerta, cost_type, n
FROM (
  SELECT cost_type,
         upper(translate(cost_type,
           'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç',
           'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc')) AS key,
         count(*) AS n
  FROM maintenance_record
  WHERE cost_type IS NOT NULL
  GROUP BY cost_type
) t
WHERE key IN (
  SELECT key FROM (
    SELECT upper(translate(cost_type,
             'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç',
             'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc')) AS key
    FROM maintenance_record WHERE cost_type IS NOT NULL GROUP BY cost_type
  ) x GROUP BY key HAVING count(*) > 1
);

COMMIT;
