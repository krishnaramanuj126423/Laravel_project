<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_generations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('client_website_id')->nullable()->constrained('client_websites')->nullOnDelete();
            $table->string('brand_name', 160);
            $table->string('industry', 80)->default('General Business');
            $table->string('layout_style', 60)->default('executive');
            $table->string('mode', 40)->default('built-in'); // built-in, gemini, openai
            $table->text('prompt');
            $table->text('sections_json')->nullable();
            $table->text('agent_summary')->nullable();
            $table->longText('generated_html');
            $table->timestamps();

            $table->index(['client_website_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_generations');
    }
};
