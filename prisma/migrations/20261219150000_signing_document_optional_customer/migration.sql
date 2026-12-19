-- Allow a signing document without a client (client is needed only when sending).
ALTER TABLE "SigningDocument" ALTER COLUMN "customerId" DROP NOT NULL;
