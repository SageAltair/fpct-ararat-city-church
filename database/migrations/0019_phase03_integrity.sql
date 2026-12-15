-- Phase 03: operational integrity, campaign delivery state, and editable church identity.
ALTER TABLE app.email_campaigns DROP CONSTRAINT IF EXISTS email_campaigns_status_check;
ALTER TABLE app.email_campaigns ADD CONSTRAINT email_campaigns_status_check
 CHECK (status IN ('draft','queued','sent','partial','failed','cancelled'));

ALTER TABLE app.email_campaign_recipients DROP CONSTRAINT IF EXISTS email_campaign_recipients_status_check;
ALTER TABLE app.email_campaign_recipients ADD CONSTRAINT email_campaign_recipients_status_check
 CHECK (status IN ('sending','sent','failed'));
ALTER TABLE app.email_campaign_recipients
 ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
 ADD COLUMN IF NOT EXISTS attempted_at timestamptz,
 ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
UPDATE app.email_campaign_recipients SET attempt_count=1,attempted_at=coalesce(sent_at,created_at) WHERE attempt_count=0;

CREATE INDEX IF NOT EXISTS email_campaign_recipient_retry_idx
 ON app.email_campaign_recipients(campaign_id,status,updated_at);

CREATE TABLE IF NOT EXISTS app.church_settings (
 id smallint PRIMARY KEY DEFAULT 1 CHECK (id=1),
 church_name text NOT NULL CHECK (char_length(trim(church_name)) BETWEEN 3 AND 180),
 abbreviation text NOT NULL CHECK (char_length(trim(abbreviation)) BETWEEN 1 AND 20),
 location text NOT NULL CHECK (char_length(trim(location)) BETWEEN 2 AND 180),
 primary_contact_name text,
 primary_contact_phone text,
 secondary_contact_name text,
 secondary_contact_phone text,
 contact_email text,
 website_url text,
 motto_en text NOT NULL DEFAULT '',
 motto_sw text NOT NULL DEFAULT '',
 vision_en text NOT NULL DEFAULT '',
 vision_sw text NOT NULL DEFAULT '',
 mission_en text NOT NULL DEFAULT '',
 mission_sw text NOT NULL DEFAULT '',
 identity_en text NOT NULL DEFAULT '',
 identity_sw text NOT NULL DEFAULT '',
 default_locale text NOT NULL DEFAULT 'sw' CHECK (default_locale IN ('sw','en')),
 updated_by text REFERENCES public."user"(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO app.church_settings(
 id,church_name,abbreviation,location,
 primary_contact_name,primary_contact_phone,secondary_contact_name,secondary_contact_phone,
 motto_en,motto_sw,vision_en,vision_sw,mission_en,mission_sw,identity_en,identity_sw
) VALUES (
 1,'FPCT Ararat City Church','ACC','Singida, Tanzania',
 'Pastor Adam','+255767932997','Church Secretary','+255747413520',
 'REACH. TRANSFORM. EMPOWER.','WAFIKIE. WABADILISHE. WAWEZESHE.',
 'To be a church that reaches many people with the Gospel of Jesus Christ and brings meaningful transformation into their lives by empowering them to attain holistic spiritual, physical, intellectual, and emotional well-being, for the glory of God.',
 'Kuwa kanisa linalowafikia watu wengi kwa Injili ya Yesu Kristo na kuleta mabadiliko yenye matokeo katika maisha yao, kwa kuwawezesha kufikia ustawi kamili wa kiroho, kimwili, kiakili na kihisia, kwa utukufu wa Mungu.',
 'To preach the Gospel of Jesus Christ, teach and equip people through the Word of God, make disciples of Christ, and serve them with love and practical action so that they may grow spiritually and attain well-being in every area of their lives.',
 'Kuhubiri Injili ya Yesu Kristo, kuwafundisha na kuwajenga watu katika Neno la Mungu, kuwafanya wanafunzi wa Kristo, na kuwahudumia kwa upendo na kwa vitendo ili waweze kukua kiroho na kufikia ustawi katika kila eneo la maisha yao.',
 'FPCT Ararat City Church is a church that leads people to Christ, builds them through the Word of God, and empowers them to live fulfilled and productive lives in every area.',
 'FPCT ARARAT CITY CHURCH ni kanisa linalomfikisha mwanadamu kwa Kristo, kumjenga katika Neno la Mungu na kumwezesha kuishi maisha yenye utimilifu na tija katika kila eneo la maisha.'
) ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS church_settings_set_updated_at ON app.church_settings;
CREATE TRIGGER church_settings_set_updated_at BEFORE UPDATE ON app.church_settings
 FOR EACH ROW EXECUTE FUNCTION app.set_updated_at();

GRANT SELECT,INSERT,UPDATE ON app.church_settings TO fpct_local_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON app.media_assets TO fpct_local_app;
GRANT SELECT,INSERT,UPDATE ON app.email_campaign_recipients TO fpct_local_app;