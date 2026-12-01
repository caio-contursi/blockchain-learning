package br.com.blocolab.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "blockchain_seed_blocks")
public class BlockchainSeedBlockEntity {

    @Id
    @Column(name = "block_index")
    private Integer blockIndex;

    @Column(nullable = false, length = 500)
    private String data;

    @Column(nullable = false)
    private long nonce;

    public BlockchainSeedBlockEntity() {
    }

    public Integer getBlockIndex() {
        return blockIndex;
    }

    public void setBlockIndex(Integer blockIndex) {
        this.blockIndex = blockIndex;
    }

    public String getData() {
        return data;
    }

    public void setData(String data) {
        this.data = data;
    }

    public long getNonce() {
        return nonce;
    }

    public void setNonce(long nonce) {
        this.nonce = nonce;
    }
}
