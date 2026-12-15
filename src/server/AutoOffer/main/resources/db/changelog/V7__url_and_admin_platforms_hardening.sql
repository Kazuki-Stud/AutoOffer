-- =====================================================================
-- V7: Strip common tracking query parameters (utm_*, fbclid, gclid)
--     inside autooffer.normalize_url while preserving significant
--     job-board params such as Indeed ?jk=...
-- =====================================================================
SET search_path TO autooffer, pg_catalog;

CREATE OR REPLACE FUNCTION normalize_url(p_url text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
    SELECT rtrim(
             regexp_replace(
               regexp_replace(
                 regexp_replace(
                   regexp_replace(
                     regexp_replace(btrim(p_url), '#.*$', ''),
                     '([?&])(?:utm_[a-zA-Z0-9_]+|fbclid|gclid)=[^&]*',
                     '\1',
                     'gi'
                   ),
                   '&{2,}', '&', 'g'
                 ),
                 '\?&', '?', 'g'
               ),
               '[?&]+$', ''
             ),
             '/'
           )
$$;
