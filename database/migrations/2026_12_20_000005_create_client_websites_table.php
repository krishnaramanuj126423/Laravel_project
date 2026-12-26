<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('client_websites', function (Blueprint $table) {
            $table->id();
            $table->string('client_name', 140);
            $table->string('website_name', 160);
            $table->string('slug', 160)->unique();
            $table->string('domain', 160)->nullable();
            $table->string('client_email', 160)->nullable();
            $table->string('industry', 80)->default('Agency & Portfolio');
            $table->string('status', 30)->default('planning'); // planning, in_progress, review, live, maintenance
            $table->string('tech_stack', 120)->default('Laravel 10 + AI Builder');
            $table->string('brand_tone', 80)->default('Executive & Modern');
            $table->text('notes')->nullable();
            $table->text('last_ai_prompt')->nullable();
            $table->longText('generated_html')->nullable();
            $table->boolean('is_featured')->default(false);
            $table->timestamp('launched_at')->nullable();
            $table->timestamps();

            $table->index(['status', 'is_featured']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_websites');
    }
};
