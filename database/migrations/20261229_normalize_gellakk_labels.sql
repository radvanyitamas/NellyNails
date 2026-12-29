UPDATE public.price_categories
SET name = replace(
  replace(
    replace(name, 'Gél Lakk', 'Géllakk'),
    'Gél lakk', 'Géllakk'
  ),
  'gél lakk', 'géllakk'
)
WHERE name LIKE '%Gél Lakk%'
   OR name LIKE '%Gél lakk%'
   OR name LIKE '%gél lakk%';

UPDATE public.prices
SET service_name = replace(
  replace(
    replace(service_name, 'Gél Lakk', 'Géllakk'),
    'Gél lakk', 'Géllakk'
  ),
  'gél lakk', 'géllakk'
),
description = replace(
  replace(
    replace(description, 'Gél Lakk', 'Géllakk'),
    'Gél lakk', 'Géllakk'
  ),
  'gél lakk', 'géllakk'
)
WHERE service_name LIKE '%Gél Lakk%'
   OR service_name LIKE '%Gél lakk%'
   OR service_name LIKE '%gél lakk%'
   OR description LIKE '%Gél Lakk%'
   OR description LIKE '%Gél lakk%'
   OR description LIKE '%gél lakk%';
