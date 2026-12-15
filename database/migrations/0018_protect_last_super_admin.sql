CREATE OR REPLACE FUNCTION app.prevent_last_super_admin_removal()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  is_removal boolean := false;
  remaining_admins integer;
BEGIN
  IF OLD.role = 'super_admin' THEN
    IF TG_OP = 'DELETE' THEN is_removal := true;
    ELSE is_removal := NEW.role IS DISTINCT FROM OLD.role;
    END IF;
  END IF;
  IF is_removal THEN
    PERFORM pg_advisory_xact_lock(hashtext('fpct:protect-last-super-admin')::bigint);
    SELECT count(*) INTO remaining_admins FROM public."user" WHERE role='super_admin';
    IF remaining_admins <= 1 THEN
      RAISE EXCEPTION 'The last super administrator cannot be removed.'
        USING ERRCODE='23514', CONSTRAINT='users_last_super_admin';
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS users_protect_last_super_admin ON public."user";
CREATE TRIGGER users_protect_last_super_admin
BEFORE UPDATE OF role OR DELETE ON public."user"
FOR EACH ROW EXECUTE FUNCTION app.prevent_last_super_admin_removal();
COMMENT ON FUNCTION app.prevent_last_super_admin_removal() IS
  'Prevents demotion or deletion of the final super administrator, including concurrent changes through any application path.';