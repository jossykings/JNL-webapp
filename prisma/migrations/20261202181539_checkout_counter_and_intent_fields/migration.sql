-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "requiresAction" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "PaymentIntent" ADD COLUMN     "clientSecret" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "Counter" (
    "key" TEXT NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Counter_pkey" PRIMARY KEY ("key")
);
