-- Order and booking news on WhatsApp; everybody can turn it off in Account.
ALTER TABLE "users" ADD COLUMN "whatsapp_alerts" BOOLEAN NOT NULL DEFAULT true;
